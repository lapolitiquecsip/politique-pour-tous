import { Briefcase, Clapperboard, Factory, Globe2, GraduationCap, HeartPulse, Home, Hourglass, Landmark, Leaf, Palmtree, Plane, Scale, Shield, Star, TrainFront, Users, Vote, Wallet, Wheat, Zap } from "lucide-react";

const ICONES: Record<string, typeof Leaf> = { wallet: Wallet, heart: HeartPulse, hourglass: Hourglass, briefcase: Briefcase, home: Home, graduation: GraduationCap, train: TrainFront, landmark: Landmark, factory: Factory, wheat: Wheat, shield: Shield, scale: Scale, globe: Globe2, users: Users, vote: Vote, clapper: Clapperboard, leaf: Leaf, zap: Zap, plane: Plane, star: Star, palmtree: Palmtree };
export default function IconeSujet({ nom, size = 20, className }: { nom: string; size?: number; className?: string }) {
  const I = ICONES[nom] ?? Landmark;
  return <I size={size} className={className} aria-hidden />;
}
