export default function Loading() {
  return (
    <div aria-hidden className="animate-pulse space-y-4 pt-1">
      <div className="h-8 w-56 rounded-lg bg-sunken" />
      <div className="h-36 rounded-xl bg-sunken" />
      <div className="h-64 rounded-xl bg-sunken" />
    </div>
  );
}
