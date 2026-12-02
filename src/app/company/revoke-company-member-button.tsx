"use client";

import { FiUserX } from "react-icons/fi";
import { revokeCompanyMember } from "./actions";

export default function RevokeCompanyMemberButton({
  membershipId,
  memberName,
}: {
  membershipId: string;
  memberName: string;
}) {
  return (
    <form
      action={revokeCompanyMember}
      className="company-member-revoke-form"
      onSubmit={(event) => {
        if (
          !window.confirm(
            `Revoke ${memberName}'s membership in this company? They will lose access to the company workspace.`,
          )
        ) {
          event.preventDefault();
        }
      }}
    >
      <input name="membershipId" type="hidden" value={membershipId} />
      <button className="company-member-revoke-button" type="submit">
        <FiUserX aria-hidden="true" />
        <span>Revoke access</span>
      </button>
    </form>
  );
}
