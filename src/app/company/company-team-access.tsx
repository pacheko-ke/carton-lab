import { redirect } from "next/navigation";
import { requireVerifiedUser } from "@/lib/account";
import { getCompanyMembership } from "@/lib/company";
import { prisma } from "@/lib/prisma";
import { inviteCompanyMember } from "./actions";
import RevokeCompanyMemberButton from "./revoke-company-member-button";

export default async function CompanyTeamAccessContent({
  invited = false,
  inviteNotice = "",
  membershipRevoked = false,
}: {
  invited?: boolean;
  inviteNotice?: string;
  membershipRevoked?: boolean;
}) {
  const user = await requireVerifiedUser();
  const membership = await getCompanyMembership(user.id);
  if (!membership || membership.role !== "OWNER") {
    redirect("/production/admin?view=account");
  }

  const [members, invitations] = await Promise.all([
    prisma.companyMembership.findMany({
      where: { companyId: membership.companyId },
      include: { user: { select: { name: true, email: true } } },
      orderBy: { createdAt: "asc" },
    }),
    prisma.companyInvitation.findMany({
      where: { companyId: membership.companyId },
      select: {
        id: true,
        email: true,
        role: true,
        expiresAt: true,
        acceptedAt: true,
        declinedAt: true,
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
  ]);
  const now = new Date();

  return (
    <section
      aria-labelledby="company-team-access-heading"
      className="production-panel company-members-card company-team-access-panel"
    >
      <div className="production-panel-heading">
        <div>
          <span className="production-panel-kicker">TEAM ACCESS</span>
          <h2 id="company-team-access-heading">Company members</h2>
        </div>
      </div>
      {invited && (
        <p className="account-notice" role="status">
          Invitation sent. The recipient can accept or decline from their PackStudio dashboard.
        </p>
      )}
      {inviteNotice === "already-member" && (
        <p className="account-notice" role="status">That user is already a member of this company.</p>
      )}
      {inviteNotice === "other-company" && (
        <p className="account-notice" role="status">That user already belongs to another company.</p>
      )}
      {inviteNotice === "invite-url-missing" && (
        <p className="account-notice" role="alert">
          The invitation is available on the recipient&apos;s dashboard, but email delivery is unavailable until AUTH_URL is configured.
        </p>
      )}
      {inviteNotice === "already-pending" && (
        <p className="account-notice" role="status">There is already an active invitation for that email address.</p>
      )}
      {membershipRevoked && (
        <p className="account-notice" role="status">Company membership revoked. That member no longer has access to this workspace.</p>
      )}
      <ul className="account-company-member-list company-member-list">
        {members.map((entry) => (
          <li key={entry.id}>
            <span>{entry.user.name || entry.user.email || "Company member"}</span>
            <span>{entry.user.email || ""}</span>
            <div className="company-member-actions">
              <strong>{entry.role}</strong>
              {entry.userId !== user.id && (
                <RevokeCompanyMemberButton
                  memberName={entry.user.name || entry.user.email || "this member"}
                  membershipId={entry.id}
                />
              )}
            </div>
          </li>
        ))}
      </ul>

      <form action={inviteCompanyMember} className="company-invite-form">
        <label className="account-profile-field" htmlFor="invite-email">
          Invite a member by email
          <input autoComplete="email" id="invite-email" maxLength={254} name="email" required type="email" />
        </label>
        <label className="account-profile-field" htmlFor="invite-role">
          Company role
          <select defaultValue="MEMBER" id="invite-role" name="role">
            <option value="MEMBER">Member</option>
            <option value="ADMIN">Admin</option>
            <option value="OWNER">Owner</option>
          </select>
        </label>
        <button className="button button-large company-invite-submit" type="submit">Send invitation</button>
      </form>

      {invitations.length > 0 && (
        <div className="company-pending-invitations">
          <h3>Invitation history</h3>
          <ul className="account-company-member-list company-member-list">
            {invitations.map((invitation) => (
              <li key={invitation.id}>
                <span>{invitation.email}</span>
                <span>
                  {invitation.acceptedAt
                    ? `Accepted ${invitation.acceptedAt.toLocaleDateString()}`
                    : invitation.declinedAt
                      ? `Declined ${invitation.declinedAt.toLocaleDateString()}`
                      : invitation.expiresAt <= now
                        ? `Expired ${invitation.expiresAt.toLocaleDateString()}`
                        : `Pending · Expires ${invitation.expiresAt.toLocaleDateString()}`}
                </span>
                <strong>{invitation.role}</strong>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
