import {
  Banknote, Baby, Book, Briefcase, Bus, Car, Clapperboard, Coffee, CreditCard, Dumbbell, Ellipsis, Film, Fuel, Gamepad2, Gift,
  GraduationCap, Heart, HeartPulse, House, Landmark, Laptop, Music, PawPrint, PiggyBank, Plane, Receipt, Shirt, ShoppingBag,
  ShoppingBasket, Smartphone, Sparkles, Stethoscope, Store, Tag, TrendingUp, UtensilsCrossed, Wallet, Wifi, Wrench, Zap,
  type LucideIcon,
} from "lucide-react";

export const ICONS: Record<string, LucideIcon> = {
  Banknote, Baby, Book, Briefcase, Bus, Car, Clapperboard, Coffee, CreditCard, Dumbbell, Ellipsis, Film, Fuel, Gamepad2, Gift,
  GraduationCap, Heart, HeartPulse, House, Landmark, Laptop, Music, PawPrint, PiggyBank, Plane, Receipt, Shirt, ShoppingBag,
  ShoppingBasket, Smartphone, Sparkles, Stethoscope, Store, Tag, TrendingUp, UtensilsCrossed, Wallet, Wifi, Wrench, Zap,
};
export const ICON_NAMES = Object.keys(ICONS);
export const iconFor = (name: string | null | undefined): LucideIcon => (name && Object.hasOwn(ICONS, name) && ICONS[name]) || Tag;
