"use client";

import { GiftsPageContent } from "@/components/admin/gifts";

export default function AdminGiftsPage() {
  return (
    <div className="p-4 sm:p-6 bg-background min-h-screen text-foreground font-sans">
      <GiftsPageContent />
    </div>
  );
}
