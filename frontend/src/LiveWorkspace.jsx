import { lazy, Suspense, useEffect, useRef, useState } from "react";
import maps from '../../shared/map-sources.json';
import {
  Landmark,
  MapPin,
  Search,
  X,
  ChevronRight,
  Info,
  ArrowUpRight,
  Phone,
  Mail,
  ExternalLink,
  UserRound,
} from "lucide-react";
const DistrictMap = lazy(() => import('./DistrictMap.jsx'));

async function api(path, body, signal) {
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error(
      "The service returned an unreadable response. Please try again.",
    );
  }
  if (!response.ok)
    throw new Error(data.error || "The request failed. Please try again.");
  return data;
}

function Portrait({ person, large = false }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [person.image]);
  return person.image && !failed ? (
    <img
      className={large ? "portrait" : ""}
      src={person.image}
      alt={large ? person.name : ""}
      width={large ? 132 : 60}
      height={large ? 159 : 74}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
    />
  ) : (
    <span
      className={large ? "portrait portrait-missing" : "portrait-missing"}
      aria-label="Photo unavailable"
    >
      <UserRound size={large ? 38 : 23} />
    </span>
  );
}

const label = (p) =>
  `${p.jurisdiction}${p.chamber === 'federal-senate' ? ' · Statewide' : p.district ? ` · District ${p.district}` : ""}`;
const chamber = (p) =>
  ({
    senate: "State senate",
    house: "State house",
    congress: "U.S. House",
    "federal-senate": "U.S. Senate",
  })[p.chamber] || p.role;
const date = (value) => (value ? String(value).slice(0, 10) : "Not listed");
const billDateLabel = bill => bill.date_kind === 'last_action' ? 'Last action' : bill.date_kind === 'record_updated' ? 'Record updated' : 'Date unavailable';
const emailUrl = (value) =>
  /^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(value)
    ? `mailto:${encodeURIComponent(value)}`
    : null;
const phoneUrl = (value) =>
  /^[+()\d\s.-]+$/.test(value) ? `tel:${value.replace(/[^+\d]/g, "")}` : null;

export default function LiveWorkspace() {
  const [query, setQuery] = useState(""),
    [data, setData] = useState(null),
    [selected, setSelected] = useState(null);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [details, setDetails] = useState(null);
  const [detailError, setDetailError] = useState(""),
    [loadingDetails, setLoadingDetails] = useState(false),
    [retry, setRetry] = useState(0);
  const [modal, setModal] = useState(null);
  const [confirmation, setConfirmation] = useState(null);
  const searchVersion = useRef(0);
  const lookupController = useRef(null),
    detailController = useRef(null),
    pending = useRef(false),
    dialog = useRef(null);
  const person = data?.people.find((p) => p.id === selected);
  useEffect(
    () => () => {
      lookupController.current?.abort();
      detailController.current?.abort();
    },
    [],
  );
  useEffect(() => {
    if (!person || !data) return;
    const controller = new AbortController();
    detailController.current = controller;
    setLoadingDetails(true);
    setDetails(null);
    setDetailError("");
    const timer = setTimeout(() => {
      controller.abort();
      setLoadingDetails(false);
      setDetailError("Loading details took too long. Please retry.");
    }, 60000);
    api(
      "/api/details",
      { id: person.id, lat: data.location.lat, lng: data.location.lng },
      controller.signal,
    )
      .then((value) => {
        if (!controller.signal.aborted) setDetails(value);
      })
      .catch((err) => {
        if (!controller.signal.aborted) setDetailError(err.message);
      })
      .finally(() => {
        clearTimeout(timer);
        if (!controller.signal.aborted) setLoadingDetails(false);
      });
    return () => { clearTimeout(timer); controller.abort(); };
  }, [data, selected, retry]);
  useEffect(() => {
    if (modal) dialog.current?.showModal();
  }, [modal]);
  function editQuery(value) {
    searchVersion.current++;
    lookupController.current?.abort(); detailController.current?.abort();
    pending.current = false; setBusy(false); setConfirmation(null); setError('');
    setData(null); setSelected(null); setDetails(null); setQuery(value);
  }
  async function search(event, confirmationToken) {
    event.preventDefault();
    if (pending.current) return;
    if (query.trim().length < 2) {
      setError("Enter an address, city and state, or ZIP code.");
      return;
    }
    pending.current = true;
    const version = ++searchVersion.current;
    setBusy(true);
    setConfirmation(null);
    setError("");
    detailController.current?.abort();
    setData(null);
    setDetails(null);
    setSelected(null);
    setLoadingDetails(false);
    setDetailError("");
    const controller = new AbortController();
    lookupController.current = controller;
    const timer = setTimeout(() => controller.abort(), 60000);
    try {
      const result = await api(
        "/api/lookup",
        { query: query.trim(), ...(confirmationToken ? { confirmation_token: confirmationToken } : {}) },
        controller.signal,
      );
      if (version !== searchVersion.current) return;
      if (result.requires_confirmation) setConfirmation(result);
      else { setData(result); setSelected(result.people[0]?.id || null); }
    } catch (err) {
      if (version !== searchVersion.current) return;
      setError(
        err.name === "AbortError"
          ? "The search took too long. Please try again."
          : err.message,
      );
    } finally {
      clearTimeout(timer);
      if (version === searchVersion.current) { pending.current = false; setBusy(false); }
    }
  }
  function close() {
    dialog.current?.close();
    setModal(null);
  }
  const office = person?.offices[0];
  const boundary = details?.boundary;
  return (
    <>
      <header className="topbar">
        <a className="brand" href="/">
          <Landmark size={25} />
          My Rep
        </a>
        <span className="workspace-title">District workspace</span>
        <button
          className="preview-label"
          onClick={() => setModal({ type: "about" })}
        >
          <Info size={15} />
          About the data
        </button>
      </header>
      <div className="workspace">
        <aside className="sidebar">
          <div className="search-block">
            <p className="eyebrow">START WITH YOUR LOCATION</p>
            <h1>
              Find your
              <br className="desktop-break" /> representatives.
            </h1>
            <p className="subtle">Look up U.S. and state legislators by location.</p>
            <form onSubmit={search}>
              <label htmlFor="location">Address or city, state</label>
              <div className="search-input">
                <MapPin size={18} />
                <input
                  id="location"
                  value={query}
                  onChange={(e) => editQuery(e.target.value)}
                  maxLength={200}
                  placeholder="e.g. Detroit, MI"
                  autoComplete="street-address"
                  aria-describedby="search-help"
                />
                <button
                  type="button"
                  aria-label="Clear location"
                  onClick={() => editQuery("")}
                >
                  <X size={16} />
                </button>
              </div>
              <button type="submit" className="primary" disabled={busy}>
                <Search size={17} />
                {busy ? "Finding representatives..." : "Find representatives"}
              </button>
            </form>
            <p className="search-help" id="search-help">
              City and state or ZIP code works too. No special formatting needed.
              Area centers are approximate. Check the returned address before relying on a district.
            </p>
            {error && (
              <p className="input-error" role="alert">
                {error}
              </p>
            )}
            {confirmation && (
              <section className="location-confirmation" aria-label="Confirm resolved location" aria-live="polite">
                <h2>Check this location first</h2>
                <p><strong>You entered:</strong> {confirmation.entered}</p>
                <p><strong>We found:</strong> {confirmation.location.name}</p>
                <ul>{confirmation.reasons.map(reason => <li key={reason}>{reason}</li>)}</ul>
                <p>No representatives have been selected. Continuing uses this approximate point, not a verified residential address.</p>
                <button type="button" className="primary" disabled={busy} onClick={event => search(event, confirmation.confirmation_token)}>Use this approximate location</button>
                <button type="button" onClick={() => { editQuery(query); document.getElementById('location')?.focus(); }}>Edit search</button>
              </section>
            )}
          </div>
          <div className="list-heading">
            <span>YOUR REPRESENTATIVES</span>
            <span>{data?.people.length || 0}</span>
          </div>
          {busy && (
            <p className="sample-note" role="status">
              Searching official records...
            </p>
          )}
          {data && !data.people.length && (
            <p className="sample-note" role="status">
              No representatives returned for this location. Try a full address.
            </p>
          )}
          <nav className="people-list" aria-label="Representative profiles">
            {data?.people.map((p) => (
              <button
                className={`person-row ${selected === p.id ? "selected" : ""}`}
                key={p.id}
                aria-pressed={selected === p.id}
                onClick={() => setSelected(p.id)}
              >
                <Portrait person={p} />
                <span>
                  <strong>{p.name}</strong>
                  <span>{p.role}</span>
                  <small>{label(p)}</small>
                </span>
                <ChevronRight size={17} />
              </button>
            ))}
          </nav>
          <div className="sidebar-note">
            <Info size={17} />
            <p>
              {data?.coverage ||
                "Representative records from OpenStates. District boundaries from the U.S. Census Bureau."}
            </p>
          </div>
          <div className="sidebar-bottom">
            <Landmark size={15} />
            <span>Public information. Closer to home.</span>
          </div>
        </aside>
        <main className="main-panel" aria-busy={busy}>
          {!data ? (
            <section className="welcome">
              <p className="eyebrow">A CLOSER LOOK AT YOUR DISTRICT</p>
              <h2>
                Representation starts
                <br />
                where you live.
              </h2>
              <p>
                Enter your location to see your legislators, explore district
                boundaries, and follow their recent bills.
              </p>
              <a href="/demo">
                Explore the sample workspace
                <ArrowUpRight size={16} />
              </a>
              <div className="welcome-map">
                <img
                  src="/assets/district-preview.png"
                  fetchPriority="high"
                  width="860"
                  height="344"
                  alt="Example of a highlighted Detroit district on a street map"
                />
                <span>Example map · Detroit</span>
              </div>
            </section>
          ) : (
            <>
              <div className="context-bar">
                <span>
                  <MapPin size={15} />
                  <span className="location-name" title={data.location.name}>
                    {data.location.name}
                  </span>
                </span>
                <span className="source-badge">OpenStates · U.S. Census</span>
              </div>
              {data.location.approximate && (
                <p className="location-notice">
                  <Info size={15} />
                  {data.confirmed_approximate ? 'These representatives match the approximate point you confirmed, not a verified residential address.' : 'This is an approximate area center. It may not match your residential district.'}
                </p>
              )}
              {person && (
                <div
                  className="district-tabs"
                  role="group"
                  aria-label="District chamber"
                >
                  {data.people.map((p) => (
                    <button
                      key={p.id}
                      className={p.id === selected ? "active" : ""}
                      aria-pressed={p.id === selected}
                      onClick={() => setSelected(p.id)}
                    >
                      {chamber(p)}
                      <span>{p.chamber === "federal-senate" ? "Statewide" : p.district || "District unavailable"}</span>
                    </button>
                  ))}
                </div>
              )}
              <Suspense fallback={<section className="map-section map-loading" role="status">Loading the district map...</section>}><DistrictMap
                live
                location={data.location}
                chamber={person?.chamber}
                geometry={boundary?.geometry}
                districtLabel={
                  person ? (person.chamber === 'federal-senate' ? 'Statewide representation' : `${chamber(person)} district ${person.district}`) : ""
                }
              /></Suspense>
              <div className="boundary-source">
                <span>
                  {loadingDetails
                    ? "Loading district boundary..."
                    : boundary?.geometry
                      ? `Census boundary vintage: ${boundary.vintage}`
                      : details?.boundary_error ||
                        boundary?.message ||
                        "No verified boundary available."}
                </span>
                <button onClick={() => setModal({ type: "source" })}>
                  About this map
                  <ArrowUpRight size={13} />
                </button>
              </div>
              {detailError && (
                <p role="alert" className="input-error">
                  {detailError}{" "}
                  <button onClick={() => setRetry(retry + 1)}>
                    Retry details
                  </button>
                </p>
              )}
              {person && (
                <>
                  <section className="profile" aria-labelledby="profile-name">
                    <div className="identity">
                      <Portrait person={person} large />
                      <div>
                        <p className="eyebrow">{person.role.toUpperCase()}</p>
                        <h2 id="profile-name">{person.name}</h2>
                        <p className="district-line">{label(person)}</p>
                        <span className="party">
                          <span />
                          {person.party}
                        </span>
                      </div>
                    </div>
                    <div className="contact">
                      <h3>Office contact</h3>
                      {office?.address && (
                        <p>
                          <MapPin size={17} />
                          {office.address}
                        </p>
                      )}
                      {office?.phone && phoneUrl(office.phone) && (
                        <a href={phoneUrl(office.phone)}>
                          <Phone size={16} />
                          {office.phone}
                        </a>
                      )}
                      {office?.email && emailUrl(office.email) && (
                        <a href={emailUrl(office.email)}>
                          <Mail size={16} />
                          {office.email}
                        </a>
                      )}
                      {person.website && (
                        <a
                          href={person.website}
                          target="_blank"
                          rel="noreferrer"
                        >
                          Official website
                          <ExternalLink size={14} />
                        </a>
                      )}
                      {!office && (
                        <p>No office contact information was supplied.</p>
                      )}
                      {person.offices.length > 1 && (
                        <button onClick={() => setModal({ type: "offices" })}>
                          All offices
                          <ArrowUpRight size={14} />
                        </button>
                      )}
                    </div>
                  </section>
                  <section className="bills live-bills">
                    <div className="section-heading">
                      <div>
                        <h2>Recent bills</h2>
                        <p>Recent sponsorship records for {person.name}.</p>
                      </div>
                      <span className="sample-tag">
                        {person.federal ? "Congress.gov" : "OpenStates"}
                      </span>
                    </div>
                    {loadingDetails ? (
                      <p role="status">Loading legislation...</p>
                    ) : details?.bill_error ? (
                      <p className="input-error" role="alert">
                        {details.bill_error}{" "}
                        <button onClick={() => setRetry(retry + 1)}>
                          Retry
                        </button>
                      </p>
                    ) : details?.bills?.length ? (
                      <div className="table-scroll">
                        <table>
                          <thead>
                            <tr>
                              <th>Bill</th>
                              <th>Title</th>
                              <th>Date</th>
                              <th>Latest action</th>
                              <th>
                                <span className="sr-only">Details</span>
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {details.bills.map((bill, index) => (
                              <tr key={bill.id || index}>
                                <td>
                                  <button
                                    className="bill-link"
                                    onClick={() =>
                                      setModal({ type: "bill", bill })
                                    }
                                  >
                                    {bill.identifier}
                                  </button>
                                </td>
                                <td>
                                  <button
                                    className="bill-title"
                                    onClick={() =>
                                      setModal({ type: "bill", bill })
                                    }
                                  >
                                    {bill.title}
                                  </button>
                                </td>
                                <td className="date"><span>{billDateLabel(bill)}</span>{bill.date && <time dateTime={bill.date}>{date(bill.date)}</time>}</td>
                                <td>
                                  <span className="status live-status">
                                    {bill.status}
                                  </span>
                                </td>
                                <td>
                                  <button
                                    className="detail-button"
                                    aria-label={`View ${bill.identifier}`}
                                    onClick={() =>
                                      setModal({ type: "bill", bill })
                                    }
                                  >
                                    <ArrowUpRight size={16} />
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      !detailError && (
                        <p className="subtle">
                          No recent sponsored bills were returned.
                        </p>
                      )
                    )}
                    <footer className="data-footer">
                      <span>
                        Source: {person.federal ? "Congress.gov" : "OpenStates"}
                      </span>
                      <button onClick={() => setModal({ type: "about" })}>
                        Data & transparency
                        <ArrowUpRight size={13} />
                      </button>
                    </footer>
                  </section>
                </>
              )}
            </>
          )}
        </main>
      </div>
      {modal && (
        <dialog
          ref={dialog}
          onCancel={() => setModal(null)}
          onClick={(e) => {
            if (e.target === dialog.current) close();
          }}
          aria-labelledby="dialog-title"
        >
          <button
            className="dialog-close"
            aria-label="Close dialog"
            onClick={close}
          >
            <X size={20} />
          </button>
          <p className="eyebrow">MY REP</p>
          <h2 id="dialog-title">
            {modal.type === "bill"
              ? modal.bill.title
              : modal.type === "offices"
                ? "Office contacts"
                : modal.type === "source"
                  ? "About this map"
                  : "Data & transparency"}
          </h2>
          {modal.type === "bill" ? (
            <>
              <p>
                {modal.bill.identifier} · {billDateLabel(modal.bill)}{modal.bill.date ? `: ${date(modal.bill.date)}` : ''}
              </p>
              <p>{modal.bill.status}</p>
              {modal.bill.url ? (
                <a
                  className="primary"
                  href={modal.bill.url}
                  target="_blank"
                  rel="noreferrer"
                >
                  Read the source record
                  <ExternalLink size={16} />
                </a>
              ) : (
                <p>No source link was provided.</p>
              )}
            </>
          ) : modal.type === "offices" ? (
            person.offices.map((o, i) => (
              <section key={i}>
                <h3>{o.name}</h3>
                <p>{o.address}</p>
                {o.phone && phoneUrl(o.phone) && (
                  <p>
                    <a href={phoneUrl(o.phone)}>{o.phone}</a>
                  </p>
                )}
                {o.email && emailUrl(o.email) && (
                  <p>
                    <a href={emailUrl(o.email)}>{o.email}</a>
                  </p>
                )}
              </section>
            ))
          ) : modal.type === "source" ? (
            <>
              <p>
                District outlines come from U.S. Census TIGERweb. We show a
                boundary only when its district number matches the selected
                representative. A location marker alone is not a district
                boundary.
              </p>
              <p>
                The configured archive uses {maps.senate.vintage} and {maps.congress.vintage}. Redistricting and
                elections can change boundaries. Confirm election districts with
                your state election office.
              </p>
              <p>U.S. senators represent the whole state; their map uses 2026 Census state boundaries.</p>
              <a
                href="https://tigerweb.geo.census.gov/"
                target="_blank"
                rel="noreferrer"
              >
                View Census TIGERweb
                <ExternalLink size={14} />
              </a>
            </>
          ) : (
            <>
              <p>
                Representative and state bill records come from OpenStates.
                Federal bills use Congress.gov when a federal representative
                with an authoritative Bioguide ID is available. Coverage is not
                guaranteed for every office.
              </p>
              <p>
                Your search is sent to Nominatim to find its coordinates, then
                to OpenStates and Census to resolve representation. Results are
                temporarily cached on the server. Addresses are not stored in
                browser history or browser storage.
              </p>
              <p>
                Map tiles come from OpenStreetMap. Source records can be
                incomplete or delayed; use official office and bill links to
                confirm details.
              </p>
            </>
          )}
        </dialog>
      )}
    </>
  );
}
