import { MarketingFooter } from "@/components/marketing-footer";
import { CookieConsent } from "@/components/cookie-consent";
import { createClient } from "@/lib/supabase/server";

export default async function MarketingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("app_settings")
    .select("value")
    .eq("key", "enable_cookie_consent")
    .single();

  const showCookieConsent = data?.value === true;

  return (
    <>
      {children}
      <MarketingFooter />
      {showCookieConsent && <CookieConsent />}
    </>
  );
}
