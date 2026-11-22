import type { Metadata } from "next";
import { KioskExperience } from "@/components/KioskExperience";

export const metadata: Metadata = { title: "Crescent Cafe · Table ordering kiosk", robots: { index: false } };

export default function KioskPage() { return <KioskExperience />; }
