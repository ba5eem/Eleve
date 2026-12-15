export function Logo({ light = false, wordmarkClassName = "" }: { light?: boolean; wordmarkClassName?: string }) {
  return (
    <span className={`flex items-center gap-2 text-lg font-semibold tracking-tight ${light ? "text-white" : "text-fg"}`}>
      <span aria-hidden className="grid h-8 w-8 place-items-center rounded-lg bg-accent font-serif text-lg leading-none text-on-accent shadow-sm shadow-accent/30">é</span>
      <span className={wordmarkClassName}>Elevé</span>
    </span>
  );
}
