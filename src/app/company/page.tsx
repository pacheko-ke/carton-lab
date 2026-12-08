import CompanyContent from "./company-content";

export const instant = false;

type CompanyPageProps = {
  searchParams: Promise<{
    updated?: string | string[];
    companyExists?: string | string[];
    "production-settings-updated"?: string | string[];
    taxPinRequired?: string | string[];
    deliverySetupUpdated?: string | string[];
  }>;
};

export default function CompanyPage(props: CompanyPageProps) {
  return <CompanyContent searchParams={props.searchParams} />;
}
