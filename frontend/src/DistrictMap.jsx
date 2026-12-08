import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { MapPin, LocateFixed, Layers } from "lucide-react";

const labels = { senate: "State senate", house: "State house", congress: "U.S. House" };
const number = (location, chamber) => location.districts[chamber].features[0].properties.BASENAME;

export default function DistrictMap({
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

