export const starterCities = [
  {
    slug: "pune",
    name: "Pune",
    region: "Maharashtra",
    country: "IN",
    lat: 18.5204,
    lng: 73.8567,
    timezone: "Asia/Kolkata",
  },
  {
    slug: "mumbai",
    name: "Mumbai",
    region: "Maharashtra",
    country: "IN",
    lat: 19.076,
    lng: 72.8777,
    timezone: "Asia/Kolkata",
  },
  {
    slug: "bengaluru",
    name: "Bengaluru",
    region: "Karnataka",
    country: "IN",
    lat: 12.9716,
    lng: 77.5946,
    timezone: "Asia/Kolkata",
  },
  {
    slug: "delhi",
    name: "Delhi",
    region: "Delhi",
    country: "IN",
    lat: 28.6139,
    lng: 77.209,
    timezone: "Asia/Kolkata",
  },
  {
    slug: "hyderabad",
    name: "Hyderabad",
    region: "Telangana",
    country: "IN",
    lat: 17.385,
    lng: 78.4867,
    timezone: "Asia/Kolkata",
  },
  {
    slug: "chennai",
    name: "Chennai",
    region: "Tamil Nadu",
    country: "IN",
    lat: 13.0827,
    lng: 80.2707,
    timezone: "Asia/Kolkata",
  },
  {
    slug: "kolkata",
    name: "Kolkata",
    region: "West Bengal",
    country: "IN",
    lat: 22.5726,
    lng: 88.3639,
    timezone: "Asia/Kolkata",
  },
  {
    slug: "ahmedabad",
    name: "Ahmedabad",
    region: "Gujarat",
    country: "IN",
    lat: 23.0225,
    lng: 72.5714,
    timezone: "Asia/Kolkata",
  },
] as const;
export type City = {
  slug: string;
  name: string;
  region: string;
  country: string;
  lat: number;
  lng: number;
  timezone: string;
};
export function validCoordinates(lat: number, lng: number) {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}
