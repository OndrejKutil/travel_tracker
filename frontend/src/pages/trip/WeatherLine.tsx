import { useEffect, useState } from 'react';
import { WeatherCredit } from '../../components/WeatherCredit';
import { weather, weatherPath, type Weather } from '../../lib/weather';
import type { Trip } from '../../lib/types';

export function WeatherLine({ trip, index }: { trip: Trip; index: number }) {
  const path = weatherPath(trip, index);
  const [w, setWeather] = useState<Weather | null>(null);
  useEffect(() => {
    let live = true;
    setWeather(null);
    if (path)
      weather(path)
        .then(answer => live && setWeather(answer))
        .catch(() => {});
    return () => {
      live = false;
    };
  }, [path]);
  if (!path) return null;
  return (
    <p className="muted" hidden={!w}>
      {w &&
        `${w.low} to ${w.high} °C, ${w.days > 1 ? 'mostly ' : ''}${w.sky}${w.days > 1 ? `, ${w.wet ? `wet on ${w.wet} of ${w.days} days` : 'dry'}` : ''}`}{' '}
      <WeatherCredit />
    </p>
  );
}
