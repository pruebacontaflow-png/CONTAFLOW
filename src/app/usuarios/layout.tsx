import { AppLayout } from "@/components/AppLayout";

// Estas pantallas no armaban su propio marco: con este layout tienen el menú lateral y las migas de pan como el resto.
export default function Layout({ children }: { children: React.ReactNode }) {
  return <AppLayout>{children}</AppLayout>;
}
