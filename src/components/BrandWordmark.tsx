export default function BrandWordmark({
  dark = false,
  className = '',
}: {
  dark?: boolean
  className?: string
}) {
  return (
    <span
      aria-label="Attend Xpress"
      className={`inline-flex items-baseline whitespace-nowrap font-serif font-bold tracking-tight ${className || 'text-xl'}`}
    >
      <span className={dark ? 'text-white' : 'text-[#183b60]'}>Attend</span>&nbsp;
      <span className={dark ? 'text-[#ff8795]' : 'text-[#c8102e]'}>Xpress</span>
    </span>
  )
}
