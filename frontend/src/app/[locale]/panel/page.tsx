"use client";

import React from "react";
import { PanelContent } from "@/components/panel";

export default function ControlPanelPage() {
  return (
    <div className="p-4 sm:p-6 flex flex-col bg-background min-h-screen text-fg-body">
      <PanelContent />
    </div>
  );
}
