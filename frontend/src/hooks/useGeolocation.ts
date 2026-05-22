import { useState, useEffect, useCallback } from 'react';

export interface Coordinates {
  lat: number;
  lng: number;
}

export interface GeolocationState {
  coords: Coordinates | null;
  error: string | null;
  loading: boolean;
  permission: 'idle' | 'requesting' | 'granted' | 'denied';
}

const STORAGE_KEY = 'mybaby_location_asked';

export function useGeolocation() {
  const [state, setState] = useState<GeolocationState>({
    coords: null,
    error: null,
    loading: false,
    permission: 'idle',
  });

  const requestLocation = useCallback(() => {
    if (!navigator.geolocation) {
      setState(s => ({ ...s, error: 'Geolocation not supported', permission: 'denied' }));
      return;
    }
    setState(s => ({ ...s, loading: true, permission: 'requesting' }));

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        localStorage.setItem(STORAGE_KEY, 'granted');
        setState({
          coords: { lat: pos.coords.latitude, lng: pos.coords.longitude },
          error: null,
          loading: false,
          permission: 'granted',
        });
      },
      (err) => {
        localStorage.setItem(STORAGE_KEY, 'denied');
        setState({
          coords: null,
          error: err.message,
          loading: false,
          permission: 'denied',
        });
      },
      { timeout: 10000, maximumAge: 300000 }
    );
  }, []);

  return { ...state, requestLocation };
}

/** Haversine formula — returns distance in kilometres */
export function getDistance(a: Coordinates, b: Coordinates): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const chord =
    sinLat * sinLat +
    Math.cos((a.lat * Math.PI) / 180) *
      Math.cos((b.lat * Math.PI) / 180) *
      sinLng * sinLng;
  return R * 2 * Math.atan2(Math.sqrt(chord), Math.sqrt(1 - chord));
}
