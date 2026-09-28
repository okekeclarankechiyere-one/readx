import { Headset } from "lucide-react";

export function SupportButton() {
  return (
    <a
      href="https://wa.me/2348068031149?text=Hello%20ReadX%20support"
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat with customer support on WhatsApp"
      className="fixed bottom-24 right-4 z-50 flex h-12 w-12 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg transition-transform hover:scale-105"
    >
      <Headset className="h-6 w-6" />
    </a>
  );
}
