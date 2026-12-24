import { useEffect } from 'react';
import { Circle, MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';

const icon = L.icon({
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
});

function Clicker({ onPick }) {
  useMapEvents({
    click(event) {
      onPick?.(event.latlng);
    },
  });
  return null;
}

function Recenter({ latitude, longitude }) {
  const map = useMap();
  useEffect(() => {
    map.setView([latitude, longitude], 16);
  }, [latitude, longitude, map]);
  return null;
}

export default function MapView({
  latitude = 13.174139,
  longitude = 80.097889,
  radius = 100,
  onPick,
}) {
  const center = [latitude, longitude];
  return (
    <MapContainer center={center} zoom={16} className="map">
      <TileLayer
        attribution="&copy; OpenStreetMap"
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <Clicker onPick={onPick} />
      <Recenter latitude={latitude} longitude={longitude} />
      <Circle
        center={center}
        radius={radius}
        pathOptions={{ color: '#2463eb', fillColor: '#2463eb', fillOpacity: 0.14 }}
      />
      <Marker position={center} icon={icon} />
    </MapContainer>
  );
}
