type LatLng = { lat: () => number; lng: () => number };
export type GoogleMapInstance = {
  fitBounds: (
    bounds: { north: number; south: number; east: number; west: number },
    padding?: number,
  ) => void;
  setCenter: (p: { lat: number; lng: number }) => void;
  setZoom: (n: number) => void;
  getZoom: () => number | undefined;
  getBounds: () => { getSouthWest: () => LatLng; getNorthEast: () => LatLng } | undefined;
  addListener: (event: string, cb: (e: { latLng: LatLng }) => void) => { remove: () => void };
};
type Marker = {
  setMap: (m: GoogleMapInstance | null) => void;
  setPosition: (p: { lat: number; lng: number }) => void;
  addListener: (event: string, cb: () => void) => { remove: () => void };
};
export type PlaceChoice = {
  placePrediction: {
    toPlace: () => {
      fetchFields: (o: { fields: string[] }) => Promise<void>;
      location: LatLng;
      formattedAddress: string;
      displayName: string;
    };
  };
};
export type GoogleMapsApi = {
  Map: new (el: HTMLElement, options: object) => GoogleMapInstance;
  Marker: new (options: object) => Marker;
  LatLng: new (lat: number, lng: number) => LatLng;
  OverlayView: {
    new (): {
      onAdd: () => void;
      onRemove: () => void;
      draw: () => void;
      setMap: (map: GoogleMapInstance | null) => void;
      getPanes: () => { overlayMouseTarget: HTMLElement } | null;
      getProjection: () => {
        fromLatLngToDivPixel: (point: LatLng) => { x: number; y: number } | null;
      };
    };
    preventMapHitsAndGesturesFrom: (element: Element) => void;
  };
  importLibrary: (
    name: string,
  ) => Promise<{ PlaceAutocompleteElement: new (options: object) => HTMLElement }>;
  event: { clearInstanceListeners: (target: unknown) => void };
};
declare global {
  interface Window {
    google?: { maps: GoogleMapsApi };
    ukGoogleReady?: () => void;
    gm_authFailure?: () => void;
  }
}
let loading: Promise<GoogleMapsApi> | null = null;
let authenticationFailed = false;
export function loadGoogleMaps(key: string) {
  if (authenticationFailed) return Promise.reject(new Error("Google Maps authentication failed."));
  if (window.google?.maps) return Promise.resolve(window.google.maps);
  if (!loading)
    loading = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      const previousAuthFailure = window.gm_authFailure;
      window.gm_authFailure = () => {
        authenticationFailed = true;
        previousAuthFailure?.();
        window.dispatchEvent(new Event("uk-google-maps-auth-failed"));
      };
      let timer: ReturnType<typeof setTimeout>;
      window.ukGoogleReady = () => {
        clearTimeout(timer);
        if (window.google) resolve(window.google.maps);
        else reject(new Error("Maps could not load."));
      };
      script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&loading=async&callback=ukGoogleReady&libraries=places&v=weekly`;
      script.async = true;
      script.onerror = () => {
        clearTimeout(timer);
        loading = null;
        reject(new Error("Google Maps is unavailable."));
      };
      timer = setTimeout(() => {
        loading = null;
        reject(new Error("Google Maps took too long to load."));
      }, 15000);
      document.head.append(script);
    });
  return loading;
}
