export function Logo({ light = false }: { light?: boolean }) {
  return (
    <span className={`flex items-center gap-2 text-lg font-semibold tracking-tight ${light ? "text-white" : "text-fg"}`}>
      <span className="grid h-8 w-8 place-items-center rounded-lg bg-accent font-serif text-lg leading-none text-white shadow-sm shadow-accent/30">é</span>
      Elevé
    </span>
  );
}
