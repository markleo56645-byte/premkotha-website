import Link from "next/link";
import { Logo } from "@/components/icons";

export const metadata = { title: "Privacy Policy — PremKotha (প্রেমকথা)" };

export default function PrivacyPage() {
  return (
    <main className="privacy-wrap">
      <Link href="/" aria-label="PremKotha home"><Logo size={36} /></Link>
      <h1>Privacy Policy — PremKotha (প্রেমকথা)</h1>
      <p>PremKotha is a short-drama viewing service by Byte Dynamics. This page explains what information we collect and why.</p>
      <p>প্রেমকথা Byte Dynamics-এর ছোট ড্রামা দেখার সেবা। আমরা কোন তথ্য নিই আর কেন নিই, তা এখানে বলা আছে।</p>
      <h2>What we collect / আমরা যা নিই</h2>
      <p>When you create an account we store your name, email address and a securely hashed password. If you sign in with Google, Google shares your name, email address and profile identifier with us; we never see your Google password. We also store your coin balance, VIP status, watch progress, saved list and check-in rewards so they follow your account. If you buy coins or VIP by bKash/Nagad, we store the transaction ID you submit to verify your payment.</p>
      <p>account খুললে আপনার নাম, ইমেইল আর নিরাপদভাবে রাখা password সংরক্ষণ করি। Google দিয়ে লগইন করলে Google আপনার নাম, ইমেইল ও পরিচয় নম্বর দেয়; আপনার Google password আমরা কখনো দেখি না। coin, VIP, কোথায় থেমেছিলেন, সংরক্ষিত তালিকা আর check-in পুরস্কারও account-এর সঙ্গে থাকে। bKash/Nagad-এ কিনলে যাচাইয়ের জন্য আপনার দেওয়া TrxID রাখি।</p>
      <h2>Cookies</h2>
      <p>We use a session cookie to keep you signed in and a guest cookie to remember your progress before you sign up. Advertising partners such as Google AdSense may use cookies to show and measure ads.</p>
      <p>লগইন ধরে রাখতে ও অতিথি অবস্থায় অগ্রগতি মনে রাখতে cookie ব্যবহার করি। Google AdSense-এর মতো বিজ্ঞাপন অংশীদার বিজ্ঞাপন দেখানো ও মাপার জন্য cookie ব্যবহার করতে পারে।</p>
      <h2>How we use it / যেভাবে ব্যবহার করি</h2>
      <p>Your information is used only to run your account, unlock episodes, process payments and improve the service. We do not sell your personal information.</p>
      <p>আপনার তথ্য শুধু account চালানো, পর্ব খোলা, payment যাচাই আর সেবা ভালো করার কাজে লাগে। আমরা আপনার ব্যক্তিগত তথ্য বিক্রি করি না।</p>
      <h2>Your choices / আপনার পছন্দ</h2>
      <p>You can watch free episodes without an account. To delete your account and its data, contact us and we will remove it.</p>
      <p>account ছাড়াই ফ্রি পর্ব দেখতে পারবেন। account ও তার তথ্য মুছতে চাইলে আমাদের জানান, মুছে দেবো।</p>
      <h2>Contact / যোগাযোগ</h2>
      <p>Byte Dynamics — markleo56645@gmail.com</p>
      <p style={{ marginTop: 24 }}><Link href="/" className="small-btn">← PremKotha</Link></p>
    </main>
  );
}
