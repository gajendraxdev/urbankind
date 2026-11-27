import { validCoordinates } from "@urbankind/shared";
export type ReportLocation = {
  lat: number;
  lng: number;
  address: string;
  neighbourhood: string;
  addressEdited: boolean;
  neighbourhoodEdited: boolean;
};
type Action =
  | { type: "restore"; lat: number; lng: number; address: string; neighbourhood: string }
  | { type: "move"; lat: number; lng: number; address?: string }
  | { type: "address"; value: string }
  | { type: "neighbourhood"; value: string }
  | { type: "resolved"; lat: number; lng: number; address: string; neighbourhood: string };
export function initialReportLocation(lat: number, lng: number): ReportLocation {
  return {
    lat,
    lng,
    address: "",
    neighbourhood: "",
    addressEdited: false,
    neighbourhoodEdited: false,
  };
}
export function reportLocationReducer(state: ReportLocation, action: Action): ReportLocation {
  if (action.type === "address") return { ...state, address: action.value, addressEdited: true };
  if (action.type === "neighbourhood")
    return { ...state, neighbourhood: action.value, neighbourhoodEdited: true };
  if (!validCoordinates(action.lat, action.lng)) return state;
  if (action.type === "restore")
    return {
      lat: action.lat,
      lng: action.lng,
      address: action.address,
      neighbourhood: action.neighbourhood,
      addressEdited: !!action.address,
      neighbourhoodEdited: !!action.neighbourhood,
    };
  if (action.type === "move") {
    const lat = Math.round(action.lat * 1e6) / 1e6,
      lng = Math.round(action.lng * 1e6) / 1e6;
    const next = lat === state.lat && lng === state.lng ? state : initialReportLocation(lat, lng);
    return action.address === undefined
      ? next
      : { ...next, address: action.address.slice(0, 120), addressEdited: !!action.address };
  }
  // A late result for the previous pin cannot refill this location's fields.
  if (action.lat !== state.lat || action.lng !== state.lng) return state;
  return {
    ...state,
    address: state.addressEdited ? state.address : action.address.slice(0, 120),
    neighbourhood: state.neighbourhoodEdited
      ? state.neighbourhood
      : action.neighbourhood.slice(0, 60),
  };
}
