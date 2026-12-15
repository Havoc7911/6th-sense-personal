export default function Skeleton({ className = '', style = {} }) {
  return (
    <div 
      className={`skeleton-base ${className}`} 
      style={{
        background: 'linear-gradient(90deg, rgba(200, 194, 184, 0.12) 25%, rgba(200, 194, 184, 0.12) 50%, rgba(200, 194, 184, 0.12) 75%)',
        backgroundSize: '200% 100%',
        animation: 'skeleton-pulse 1.5s infinite ease-in-out',
        borderRadius: '8px',
        ...style
      }}
    />
  );
}
