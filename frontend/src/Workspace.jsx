import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import {
  ArrowUpRight,
  ChevronRight,
  MapPin,
  Search,
  Phone,
  Mail,
  Clock,
  LocateFixed,
  Layers,
  X,
  Landmark,
  ExternalLink,
  Info,
} from "lucide-react";

const profiles = [
  {
    id: "senate",
    name: "Alex Morgan",
    role: "State Senator",
    chamber: "Michigan Senate",
    image: "/assets/alex.png",
    office: "State Capitol, Lansing, MI",
    bills: [
      [
        "SB 1184",
        "Clean Neighborhoods Grant Program",
        "Nov 24, 2026",
        "In committee",
      ],
      [
        "SB 1176",
        "Affordable Housing Tax Credit Expansion",
        "Nov 17, 2026",
        "Reported",
      ],
      [
        "SB 1162",
        "Public Transit Service Reliability Act",
        "Nov 5, 2026",
        "Introduced",
      ],
    ],
  },
  {
    id: "house",
    name: "Jordan Ellis",
    role: "State Representative",
    chamber: "Michigan House",
    image: "/assets/jordan.png",
    office: "House Office Building, Lansing, MI",
    bills: [
      ["HB 5623", "Small Business Relief Act", "Nov 20, 2026", "In committee"],
      [
        "HB 5648",
        "School Facilities Modernization Act",
        "Nov 18, 2026",
        "Introduced",
      ],
    ],
  },
  {
    id: "congress",
    name: "Taylor Brooks",
    role: "U.S. Representative",
    chamber: "U.S. House",
    image: "/assets/taylor.png",
    office: "House Office Building, Washington, DC",
    bills: [
      [
        "H.R. 5421",
        "American Manufacturing Resilience Act",
        "Nov 19, 2026",
        "In committee",
      ],
      [
        "H.R. 5477",
        "Clean Water for Communities Act",
        "Nov 12, 2026",
        "Introduced",
      ],
    ],
  },
];
const labels = {
  senate: "State senate",
  house: "State house",
  congress: "U.S. House",
};
const number = (location, chamber) =>
  location.districts[chamber].features[0].properties.BASENAME;

export function DistrictMap({
  location,
  chamber,
  live = false,
  geometry = null,
  districtLabel = "",
}) {
  const element = useRef(null),
    map = useRef(null),
    shape = useRef(null),
    point = useRef(null);
  const [tileError, setTileError] = useState(false),
    [visible, setVisible] = useState(true);
  useEffect(() => {
    const instance = L.map(element.current, {
      zoomControl: false,
      scrollWheelZoom: false,
    }).setView([location.lat, location.lng], 11);
    map.current = instance;
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
      maxZoom: 19,
    })
      .addTo(instance)
      .on("tileerror", () => setTileError(true));
    L.control.zoom({ position: "bottomright" }).addTo(instance);
    L.control
      .scale({ position: "bottomleft", imperial: true, metric: false })
      .addTo(instance);
    const observer = new ResizeObserver(() => instance.invalidateSize());
    observer.observe(element.current);
    return () => {
      observer.disconnect();
      instance.remove();
      map.current = null;
    };
  }, []);
  useEffect(() => {
    shape.current?.remove();
    point.current?.remove();
    const geojson = live ? geometry : location.districts[chamber];
    shape.current = geojson
      ? L.geoJSON(geojson, {
          style: {
            color: "#087c7b",
            weight: 2.5,
            fillColor: "#159b95",
            fillOpacity: visible ? 0.16 : 0,
            opacity: visible ? 1 : 0,
          },
        }).addTo(map.current)
      : null;
    point.current = L.circleMarker([location.lat, location.lng], {
      radius: 6,
      fillColor: "#172c2b",
      color: "#fff",
      weight: 3,
      fillOpacity: 1,
    })
      .addTo(map.current)
      .bindTooltip(
        document.createTextNode(
          live ? "Searched location" : "City-center sample point",
        ),
      );
    if (shape.current)
      map.current.fitBounds(shape.current.getBounds(), {
        padding: [40, 40],
        animate: false,
      });
    else map.current.setView([location.lat, location.lng], 12);
  }, [location, chamber, geometry, live]);
  useEffect(() => {
    shape.current?.setStyle({
      fillOpacity: visible ? 0.16 : 0,
      opacity: visible ? 1 : 0,
    });
  }, [visible]);
  return (
    <section className="map-section" aria-label="District boundary map">
      <div className="map" ref={element} />
      <div className="map-label">
        <MapPin size={15} />
        <span>
          {location.name}
          <small>
            {live ? "Searched location" : "City-center sample point"}
          </small>
        </span>
      </div>
      <div className="map-actions">
        <button
          title="Fit district in view"
          aria-label="Fit district in view"
          onClick={() =>
            shape.current
              ? map.current.fitBounds(shape.current.getBounds(), {
                  padding: [40, 40],
                })
              : map.current.setView([location.lat, location.lng], 12)
          }
        >
          <LocateFixed size={19} />
        </button>
        <button
          title="Toggle district boundary"
          aria-label="Toggle district boundary"
          aria-pressed={visible}
          disabled={live && !geometry}
          onClick={() => setVisible(!visible)}
        >
          <Layers size={19} />
        </button>
      </div>
      {tileError && (
        <div className="map-error" role="status">
          Street map unavailable. Location and available boundaries remain
          visible.
        </div>
      )}
      <div className="map-key">
        <span className="boundary-key" />
        {live
          ? geometry
            ? districtLabel
            : "Boundary unavailable"
          : `${labels[chamber]} district ${number(location, chamber)}`}
        <span className="key-dot" />
        {live ? "Location" : "Sample point"}
      </div>
    </section>
  );
}

export default function Workspace() {
  const [data, setData] = useState(null),
    [loadError, setLoadError] = useState(false);
  const [locationId, setLocationId] = useState("detroit"),
    [query, setQuery] = useState("Detroit, MI");
  const [selected, setSelected] = useState("senate"),
    [error, setError] = useState("");
  const [modal, setModal] = useState(null),
    [suggestions, setSuggestions] = useState(false);
  const dialog = useRef(null);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/data/districts.json", { signal: controller.signal })
      .then((r) => {
        if (!r.ok) throw new Error("District data unavailable");
        return r.json();
      })
      .then(setData)
      .catch((e) => {
        if (e.name !== "AbortError") setLoadError(true);
      });
    return () => controller.abort();
  }, []);
  useEffect(() => {
    if (modal) dialog.current?.showModal();
  }, [modal]);
  function chooseLocation(item) {
    setLocationId(item.id);
    setQuery(item.name);
    setError("");
    setSuggestions(false);
  }
  function search(event) {
    event.preventDefault();
    const q = query.trim().toLowerCase();
    const match = data.locations.find(
      (item) =>
        q === item.name.toLowerCase() ||
        q === item.name.split(",")[0].toLowerCase(),
    );
    if (!match) {
      setError(
        "This preview includes Detroit, Lansing, and Ann Arbor. Choose a sample city below.",
      );
      setSuggestions(true);
      return;
    }
    chooseLocation(match);
  }
  const person = profiles.find((p) => p.id === selected),
    location = data?.locations.find((l) => l.id === locationId);
  function closeDialog() {
    dialog.current?.close();
    setModal(null);
  }
  return (
    <>
      <header className="topbar">
        <a href="/" className="brand">
          <Landmark size={25} strokeWidth={1.8} />
          Who Represents Me
        </a>
        <span className="workspace-title">District workspace</span>
        <button
          className="preview-label"
          onClick={() => setModal({ type: "about" })}
        >
          <span />
          Design preview
          <Info size={14} />
        </button>
      </header>
      {!data ? (
        <main className="load-state" role="status">
          {loadError ? (
            <>
              District data could not be loaded.{" "}
              <button onClick={() => window.location.reload()}>
                Try again
              </button>
            </>
          ) : (
            "Loading district workspace..."
          )}
        </main>
      ) : (
        <div className="workspace">
          <aside className="sidebar">
            <div className="search-block">
              <p className="eyebrow">START WITH YOUR LOCATION</p>
              <h1>
                Find your
                <br className="desktop-break" /> representatives.
              </h1>
              <p className="subtle">
                Your district. Your officials. Your voice.
              </p>
              <form onSubmit={search}>
                <label htmlFor="location">Location</label>
                <div className="search-input">
                  <MapPin size={18} />
                  <input
                    id="location"
                    value={query}
                    maxLength={120}
                    onChange={(e) => {
                      setQuery(e.target.value);
                      setError("");
                    }}
                    placeholder="City, state"
                    aria-describedby={error ? "search-error" : "search-help"}
                  />
                  <button
                    type="button"
                    aria-label="Clear location"
                    onClick={() => setQuery("")}
                  >
                    <X size={15} />
                  </button>
                </div>
                <button className="primary" type="submit">
                  <Search size={17} />
                  Find representatives
                </button>
              </form>
              <p id="search-help" className="search-help">
                Preview cities:{" "}
                <button
                  onClick={() => setSuggestions(!suggestions)}
                  aria-expanded={suggestions}
                >
                  Detroit + 2 more
                </button>
              </p>
              {error && (
                <p className="input-error" id="search-error" role="alert">
                  {error}
                </p>
              )}
              {suggestions && (
                <div className="suggestions">
                  {data.locations.map((item) => (
                    <button key={item.id} onClick={() => chooseLocation(item)}>
                      {item.name}
                      <ChevronRight size={14} />
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="list-heading">
              <span>YOUR REPRESENTATIVES</span>
              <span>03</span>
            </div>
            <p className="sample-note">Fictional profiles for this preview</p>
            <nav className="people-list" aria-label="Representative profiles">
              {profiles.map((p) => (
                <button
                  className={`person-row ${selected === p.id ? "selected" : ""}`}
                  key={p.id}
                  onClick={() => setSelected(p.id)}
                  aria-pressed={selected === p.id}
                >
                  <img src={p.image} alt="" />
                  <span>
                    <strong>{p.name}</strong>
                    <span>{p.role}</span>
                    <small>
                      {p.chamber} · District {number(location, p.id)}
                    </small>
                  </span>
                  <ChevronRight size={17} />
                </button>
              ))}
            </nav>
            <div className="sidebar-note">
              <Info size={17} />
              <p>
                District outlines are real Census data. Profiles and legislation
                are illustrative.
              </p>
            </div>
            <div className="sidebar-bottom">
              <Landmark size={15} />
              <span>Public information. Closer to home.</span>
            </div>
          </aside>
          <main className="main-panel">
            <div className="context-bar">
              <span>
                <MapPin size={15} />
                {location.name}
                <ChevronRight size={14} />
                <strong>Your districts</strong>
              </span>
              <span className="source-badge">U.S. Census boundaries</span>
            </div>
            <div
              className="district-tabs"
              role="group"
              aria-label="District chamber"
            >
              {profiles.map((p) => (
                <button
                  key={p.id}
                  className={selected === p.id ? "active" : ""}
                  aria-pressed={selected === p.id}
                  onClick={() => setSelected(p.id)}
                >
                  {labels[p.id]}
                  <span>{number(location, p.id)}</span>
                </button>
              ))}
            </div>
            <DistrictMap location={location} chamber={selected} />
            <div className="boundary-source">
              <span>
                Boundary vintage:{" "}
                {selected === "congress"
                  ? "119th Congress"
                  : "2024 state districts"}{" "}
                · BAS 2026
              </span>
              <button onClick={() => setModal({ type: "source" })}>
                About this map
                <ArrowUpRight size={13} />
              </button>
            </div>
            <section className="profile" aria-labelledby="profile-name">
              <div className="identity">
                <img
                  className="portrait"
                  src={person.image}
                  alt={`${person.name}, fictional sample profile`}
                />
                <div>
                  <p className="eyebrow">{person.role.toUpperCase()}</p>
                  <h2 id="profile-name">{person.name}</h2>
                  <p className="district-line">
                    {person.chamber} · District {number(location, selected)}
                  </p>
                  <span className="party">
                    <span />
                    Democratic
                  </span>
                  <span className="sample-tag">Sample profile</span>
                </div>
              </div>
              <div className="contact">
                <h3>Office contact</h3>
                <p>
                  <MapPin size={17} />
                  {person.office}
                </p>
                <button onClick={() => setModal({ type: "contact" })}>
                  <Phone size={16} />
                  View contact options
                  <ArrowUpRight size={13} />
                </button>
                <button onClick={() => setModal({ type: "contact" })}>
                  <Mail size={16} />
                  Send a message
                  <ArrowUpRight size={13} />
                </button>
                <p>
                  <Clock size={16} />
                  Office hours not verified
                </p>
              </div>
            </section>
            <section className="bills" aria-labelledby="bills-heading">
              <div className="section-heading">
                <div>
                  <h2 id="bills-heading">Recent bills</h2>
                  <p>Legislation sponsored by {person.name.split(" ")[0]}.</p>
                </div>
                <span className="sample-tag">Illustrative legislation</span>
              </div>
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Bill</th>
                      <th>Title</th>
                      <th>Updated</th>
                      <th>Status</th>
                      <th>
                        <span className="sr-only">Details</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {person.bills.map((bill) => (
                      <tr key={bill[0]}>
                        <td>
                          <button
                            className="bill-link"
                            onClick={() => setModal({ type: "bill", bill })}
                          >
                            {bill[0]}
                          </button>
                        </td>
                        <td>
                          <button
                            className="bill-title"
                            onClick={() => setModal({ type: "bill", bill })}
                          >
                            {bill[1]}
                          </button>
                        </td>
                        <td className="date">{bill[2]}</td>
                        <td>
                          <span
                            className={`status ${bill[3] === "Introduced" ? "introduced" : ""}`}
                          >
                            {bill[3]}
                          </span>
                        </td>
                        <td>
                          <button
                            className="detail-button"
                            aria-label={`View ${bill[0]}`}
                            onClick={() => setModal({ type: "bill", bill })}
                          >
                            <ArrowUpRight size={16} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <footer className="data-footer">
                <span>Planned sources: OpenStates & Congress.gov</span>
                <button onClick={() => setModal({ type: "about" })}>
                  Data & transparency
                  <ArrowUpRight size={13} />
                </button>
              </footer>
            </section>
          </main>
        </div>
      )}
      {modal && (
        <dialog
          ref={dialog}
          onCancel={() => setModal(null)}
          onClick={(e) => {
            if (e.target === dialog.current) closeDialog();
          }}
          aria-labelledby="dialog-title"
        >
          <button
            className="dialog-close"
            aria-label="Close dialog"
            onClick={closeDialog}
          >
            <X size={20} />
          </button>
          <p className="eyebrow">WHO REPRESENTS ME</p>
          <h2 id="dialog-title">
            {modal.type === "bill"
              ? modal.bill[1]
              : modal.type === "contact"
                ? "Contact information"
                : modal.type === "source"
                  ? "About this district map"
                  : "A clearer view of representation"}
          </h2>
          {modal.type === "bill" ? (
            <>
              <p className="modal-meta">
                {modal.bill[0]} · {modal.bill[3]} · {modal.bill[2]}
              </p>
              <p>
                This bill is fictional sample content used to preview the
                legislation view. It is not an official legislative record.
              </p>
              <a
                className="primary"
                href="https://www.congress.gov/"
                target="_blank"
                rel="noreferrer"
              >
                Explore Congress.gov
                <ExternalLink size={16} />
              </a>
            </>
          ) : modal.type === "contact" ? (
            <>
              <p>
                {person.name} is a fictional profile. Contact details will come
                from verified representative records when live lookup is
                connected.
              </p>
              <p>No message has been sent.</p>
              <a
                className="primary"
                href={
                  selected === "congress"
                    ? "https://www.house.gov/representatives/find-your-representative"
                    : selected === "house"
                      ? "https://www.house.mi.gov/"
                      : "https://senate.michigan.gov/"
                }
                target="_blank"
                rel="noreferrer"
              >
                Open official directory
                <ExternalLink size={16} />
              </a>
            </>
          ) : modal.type === "source" ? (
            <>
              <p>
                The teal outline is real U.S. Census TIGERweb geometry for the
                selected chamber. The dot is a city-center sample point, not
                your home address.
              </p>
              <p>
                Vintage: BAS 2026, using 119th Congressional Districts and 2024
                state legislative districts. These boundaries are a dated
                snapshot, not a guarantee of current election districts.
              </p>
              <a
                href="https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/Legislative/MapServer"
                target="_blank"
                rel="noreferrer"
              >
                View Census source <ExternalLink size={14} />
              </a>
            </>
          ) : (
            <>
              <p>
                This interactive design preview covers Detroit, Lansing, and Ann
                Arbor. District boundaries are real. People, portraits, party
                affiliations, and bills are fictional examples.
              </p>
              <p>
                Live representative lookup and nationwide address search are not
                connected yet. No API credentials are sent to this frontend.
              </p>
            </>
          )}
        </dialog>
      )}
    </>
  );
}
