import { HiStar } from 'react-icons/hi';

export default function Stars({ value = 0, size = '1rem' }) {
  return (
    <span aria-label={`${value} out of 5`} style={{ display: 'inline-flex', gap: 2, fontSize: size }}>
      {[1, 2, 3, 4, 5].map((n) => <HiStar key={n} style={{ color: n <= Math.round(value) ? 'var(--c-accent)' : 'rgba(255,255,255,0.18)' }} />)}
    </span>
  );
}
