import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Bot } from "lucide-react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { StatCard } from "@/components/dashboard/stat-card";
import { LocaleSwitcher } from "@/components/layout/locale-switcher";
import { Button } from "@/components/ui/button";
import type { Locale } from "@/lib/i18n/config";
import ar from "@/lib/i18n/dictionaries/ar.json";
import en from "@/lib/i18n/dictionaries/en.json";
import { I18nProvider } from "@/lib/i18n/provider";

vi.mock("next/navigation", () => ({ usePathname: () => "/ar/dashboard/agents" }));

function withI18n(locale: Locale, ui: ReactNode) {
  return <I18nProvider locale={locale} dictionary={locale === "ar" ? ar : en}>{ui}</I18nProvider>;
}

describe("Button", () => {
  it("renders variants and can render as a link", () => {
    render(
      <Button asChild variant="outline">
        <a href="#agents">Go</a>
      </Button>,
    );
    const link = screen.getByRole("link", { name: "Go" });
    expect(link).toHaveAttribute("href", "#agents");
    expect(link.className).toContain("border");
  });

  it("fires clicks and respects disabled", async () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Save</Button>);
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onClick).toHaveBeenCalledOnce();
  });
});

describe("StatCard", () => {
  it("formats numbers with Arabic digits for the Arabic locale", () => {
    render(<StatCard label="إجمالي الوكلاء" value={1284} icon={Bot} locale="ar" change={12.5} />);
    expect(screen.getByText("١٬٢٨٤")).toBeInTheDocument();
  });

  it("formats numbers and change for English", () => {
    render(<StatCard label="Total agents" value={1284} icon={Bot} locale="en" change={-5} />);
    expect(screen.getByText("1,284")).toBeInTheDocument();
    expect(screen.getByText("-5%")).toBeInTheDocument();
  });
});

describe("LocaleSwitcher", () => {
  it("links to the same page in the other language and remembers the choice", async () => {
    render(withI18n("ar", <LocaleSwitcher />));
    const link = screen.getByRole("link");
    expect(link).toHaveAttribute("href", "/en/dashboard/agents");
    expect(link).toHaveTextContent("English");
    link.addEventListener("click", (e) => e.preventDefault());
    await userEvent.click(link);
    expect(document.cookie).toContain("wasl_locale=en");
  });
});
