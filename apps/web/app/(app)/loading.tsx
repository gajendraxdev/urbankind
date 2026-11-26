export default function Loading() {
  return (
    <div aria-label="Loading your community">
      <div className="skeleton" style={{ height: 90, marginBottom: 24 }} />
      <div className="grid-2">
        <div className="skeleton" />
        <div className="skeleton" />
      </div>
    </div>
  );
}
