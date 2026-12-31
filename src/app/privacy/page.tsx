import Link from "next/link";
import { Logo } from "@/components/icons";

export const metadata = { title: "Privacy Policy — PremKotha" };

export default function PrivacyPage() {
  return (
    <main className="privacy-wrap">
      <Link href="/" aria-label="PremKotha home"><Logo size={36} /></Link>
      <h1>Privacy Policy — PremKotha</h1>
      <p>PremKotha is a short-drama viewing service by Byte Dynamics. This page explains what information we collect and why.</p>
      <h2>What we collect</h2>
      <p>When you create an account we store your name, email address and a securely hashed password. If you sign in with Google, Google shares your name, email address and profile identifier with us; we never see your Google password. We also store your coin balance, VIP status, watch progress, saved list and check-in rewards so they follow your account. If you buy coins or VIP by bKash/Nagad, we store the transaction ID you submit to verify your payment.</p>
      <h2>Cookies</h2>
      <p>We use a session cookie to keep you signed in and a guest cookie to remember your progress before you sign up. Advertising partners such as Google AdSense may use cookies to show and measure ads.</p>
      <h2>How we use it</h2>
      <p>Your information is used only to run your account, unlock episodes, process payments and improve the service. We do not sell your personal information.</p>
      <h2>Your choices</h2>
      <p>You can watch free episodes without an account. To delete your account and its data, contact us and we will remove it.</p>
      <h2>Contact</h2>
      <p>Byte Dynamics — markleo56645@gmail.com</p>
      <p style={{ marginTop: 24 }}><Link href="/" className="small-btn">← PremKotha</Link></p>
    </main>
  );
}
