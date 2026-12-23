const paths = {
  activity: 'M3 12h4l3-8 4 16 3-8h4',
  arrowRight: 'M5 12h14m-6-6 6 6-6 6',
  arrowLeft: 'M19 12H5m6-6-6 6 6 6',
  chevronDown: 'm6 9 6 6 6-6',
  plus: 'M12 5v14M5 12h14',
  check: 'm5 12 4 4L19 6',
  close: 'm6 6 12 12M6 18 18 6',
  home: 'm3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-8H9v8H4a1 1 0 0 1-1-1Z',
  dumbbell: 'm6 6 12 12M4 9l5-5M15 20l5-5M2 7l5-5M17 22l5-5M6 12l6-6M12 18l6-6',
  leaf: 'M20 4C9 2 3 7 5 15c3 8 15 5 15-11ZM5 20l10-10',
  note: 'M14 3H5v18h14V8Zm0 0v5h5M8 12h8M8 16h5',
  chart: 'M4 3v17h17M8 15v-4M13 15V6M18 15v-7',
  heart: 'M20.8 4.6a5.4 5.4 0 0 0-7.6 0L12 5.8l-1.2-1.2a5.4 5.4 0 0 0-7.6 7.6L12 21l8.8-8.8a5.4 5.4 0 0 0 0-7.6Z',
  user: 'M20 21v-2a7 7 0 0 0-14 0v2M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
  logout: 'M9 4H4v16h5m5-12 4 4-4 4m-5-4h13',
  eye: 'M2 12s3-7 10-7 10 7 10 7-3 7-10 7S2 12 2 12Zm13 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  eyeOff: 'm3 3 18 18M10.6 5.1 12 5c7 0 10 7 10 7a19 19 0 0 1-3 4M6.5 6.5A21 21 0 0 0 2 12s3 7 10 7a12 12 0 0 0 5.5-1.5M10 10a3 3 0 0 0 4 4',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 7v5l3 2',
  calendar: 'M4 5h16v16H4ZM4 10h16M8 3v4M16 3v4',
};

export default function Icon({ name, size = 22, ...props }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" {...props}><path d={paths[name] || paths.activity} /></svg>;
}
