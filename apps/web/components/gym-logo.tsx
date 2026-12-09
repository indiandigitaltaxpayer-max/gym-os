export function GymLogo({ name, logo }: { name: string; logo?: string | null }) {
  return logo ? <img className="gym-logo" src={logo} alt={`${name} logo`} /> : <span className="brand-mark">{name.trim().charAt(0).toUpperCase() || "G"}</span>;
}
