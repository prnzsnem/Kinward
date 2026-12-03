package com.kinward;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.*;

@RestController
@RequestMapping("/api/v1")
class FamilyController {
    record FamilyBody(@NotBlank @Size(max=150) String name) {}
    record InviteBody(@NotBlank @Email @Size(max=255) String email, @NotNull @Pattern(regexp="ADMIN|MEMBER") String role) {}
    record AcceptBody(@NotBlank @Pattern(regexp="[A-Za-z0-9_-]{43}") String token) {}
    record RoleBody(@NotNull @Pattern(regexp="ADMIN|MEMBER") String role) {}
    private final JdbcTemplate db;
    private final FamilyAccess access;
    private final InvitationEmail invitationEmail;
    FamilyController(JdbcTemplate db, FamilyAccess access, InvitationEmail invitationEmail) {
        this.db = db;
        this.access = access;
        this.invitationEmail = invitationEmail;
    }
    private UUID user(Authentication a) { return UUID.fromString(a.getName()); }

    @GetMapping("/families")
    List<Map<String, Object>> list(Authentication a) {
        return db.queryForList("""
            SELECT f.id,f.name,m.role FROM families f JOIN family_members m ON m.family_id=f.id
            WHERE m.user_id=? AND m.status='ACTIVE' ORDER BY f.created_at DESC
            """, user(a));
    }
    @PostMapping("/families") @ResponseStatus(HttpStatus.CREATED) @Transactional
    Map<String, Object> create(@Valid @RequestBody FamilyBody body, Authentication a) {
        UUID id = UUID.randomUUID(), actor = user(a);
        db.update("INSERT INTO families(id,name,owner_user_id) VALUES (?,?,?)", id, body.name().strip(), actor);
        db.update("INSERT INTO family_members(family_id,user_id,role,joined_at) VALUES (?,?,'OWNER',now())", id, actor);
        access.audit(id, actor, "FAMILY_CREATED", "family", id);
        return Map.of("id", id, "name", body.name().strip(), "role", "OWNER");
    }
    @GetMapping("/families/{family}/members")
    List<Map<String, Object>> members(@PathVariable UUID family, Authentication a) {
        UUID actor = user(a);
        boolean owner = access.member(family, actor).equals("OWNER");
        return db.queryForList("""
            SELECT u.id AS "userId",u.email,u.full_name AS "fullName",m.role,
              ((? OR u.id=?) AND m.leave_requested_at IS NOT NULL) AS "leaveRequested"
            FROM family_members m JOIN users u ON u.id=m.user_id
            WHERE m.family_id=? AND m.status='ACTIVE' ORDER BY m.joined_at,u.id
            """, owner, actor, family);
    }
    @PatchMapping("/families/{family}/members/{target}") @ResponseStatus(HttpStatus.NO_CONTENT) @Transactional
    void role(@PathVariable UUID family, @PathVariable UUID target, @Valid @RequestBody RoleBody body, Authentication a) {
        access.lock(family);
        access.owner(family, user(a));
        if (access.member(family, target).equals("OWNER"))
            throw new ResponseStatusException(HttpStatus.CONFLICT, "The owner role cannot be changed.");
        db.update("UPDATE family_members SET role=? WHERE family_id=? AND user_id=?", body.role(), family, target);
        // Pending invitations issued by a demoted administrator no longer authorize enrollment.
        if (body.role().equals("MEMBER")) revokeIssued(family, target);
        access.audit(family, user(a), "MEMBER_ROLE_" + body.role(), "user", target);
    }
    @PostMapping("/families/{family}/leave-requests") @ResponseStatus(HttpStatus.NO_CONTENT) @Transactional
    void requestLeave(@PathVariable UUID family, Authentication a) {
        access.lock(family);
        UUID actor = user(a);
        if (access.member(family, actor).equals("OWNER"))
            throw new ResponseStatusException(HttpStatus.CONFLICT, "The owner cannot request to leave.");
        int changed = db.update("""
            UPDATE family_members SET leave_requested_at=now()
            WHERE family_id=? AND user_id=? AND leave_requested_at IS NULL
            """, family, actor);
        if (changed > 0) access.audit(family, actor, "MEMBER_LEAVE_REQUESTED", "user", actor);
    }
    @DeleteMapping("/families/{family}/members/{target}") @ResponseStatus(HttpStatus.NO_CONTENT) @Transactional
    void remove(@PathVariable UUID family, @PathVariable UUID target, Authentication a) {
        access.lock(family);
        UUID actor = user(a);
        access.owner(family, actor);
        if (access.member(family, target).equals("OWNER"))
            throw new ResponseStatusException(HttpStatus.CONFLICT, "The owner cannot leave or be removed.");
        int approved = db.update("""
            UPDATE family_members SET status='REMOVED',leave_requested_at=NULL
            WHERE family_id=? AND user_id=? AND leave_requested_at IS NOT NULL
            """, family, target);
        if (approved == 0)
            db.update("UPDATE family_members SET status='REMOVED' WHERE family_id=? AND user_id=?", family, target);
        revokeIssued(family, target);
        db.update("UPDATE device_consents SET revoked_at=now() WHERE device_id IN (SELECT id FROM devices WHERE family_id=? AND user_id=?) AND revoked_at IS NULL", family, target);
        db.update("UPDATE devices SET revoked_at=now(),management_status='REVOKED' WHERE family_id=? AND user_id=? AND revoked_at IS NULL", family, target);
        access.audit(family, actor, approved > 0 ? "MEMBER_LEAVE_APPROVED" : "MEMBER_REMOVED", "user", target);
    }
    private void revokeIssued(UUID family, UUID user) {
        db.update("UPDATE family_invitations SET revoked_at=now() WHERE family_id=? AND created_by=? AND accepted_at IS NULL AND revoked_at IS NULL", family, user);
    }
    @PostMapping("/families/{family}/invitations") @ResponseStatus(HttpStatus.CREATED) @Transactional
    Map<String, Object> invite(@PathVariable UUID family, @Valid @RequestBody InviteBody body, Authentication a) {
        access.lock(family);
        UUID actor = user(a);
        String role = access.admin(family, actor);
        if (body.role().equals("ADMIN") && !role.equals("OWNER"))
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only the owner can invite administrators.");
        String email = AuthController.email(body.email());
        Integer members = db.queryForObject("SELECT count(*) FROM family_members m JOIN users u ON u.id=m.user_id WHERE m.family_id=? AND u.email=? AND m.status='ACTIVE'", Integer.class, family, email);
        if (members != null && members > 0) throw new ResponseStatusException(HttpStatus.CONFLICT, "This person is already a member.");
        Integer pending = db.queryForObject("SELECT count(*) FROM family_invitations WHERE family_id=? AND invited_email=? AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at>now()", Integer.class, family, email);
        if (pending != null && pending > 0) throw new ResponseStatusException(HttpStatus.CONFLICT, "A pending invitation already exists. Revoke it before creating another.");
        UUID id = UUID.randomUUID();
        String token = Tokens.create();
        Instant expires = Instant.now().plusSeconds(48 * 3600);
        db.update("INSERT INTO family_invitations(id,family_id,invited_email,invited_role,token_hash,expires_at,created_by) VALUES (?,?,?,?,?,?,?)", id, family, email, body.role(), Tokens.hash(token), Timestamp.from(expires), actor);
        access.audit(family, actor, "INVITATION_CREATED", "invitation", id);
        Map<String, Object> result = new LinkedHashMap<>(Map.of(
            "id", id, "email", email, "role", body.role(), "token", token, "expiresAt", expires));
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override public void afterCommit() {
                result.put("emailDelivery", invitationEmail.deliver(email, token));
            }
        });
        return result;
    }
    @GetMapping("/families/{family}/invitations")
    List<Map<String, Object>> invitations(@PathVariable UUID family, Authentication a) {
        access.admin(family, user(a));
        return db.queryForList("""
            SELECT id,invited_email AS email,invited_role AS role,expires_at AS "expiresAt",created_by AS "createdBy",
              CASE WHEN accepted_at IS NOT NULL THEN 'ACCEPTED' WHEN revoked_at IS NOT NULL THEN 'REVOKED'
                   WHEN expires_at<=now() THEN 'EXPIRED' ELSE 'PENDING' END AS status
            FROM family_invitations WHERE family_id=? ORDER BY created_at DESC LIMIT 100
            """, family);
    }
    @DeleteMapping("/families/{family}/invitations/{id}") @ResponseStatus(HttpStatus.NO_CONTENT) @Transactional
    void revoke(@PathVariable UUID family, @PathVariable UUID id, Authentication a) {
        access.lock(family);
        String role = access.admin(family, user(a));
        var rows = db.queryForList("SELECT created_by FROM family_invitations WHERE id=? AND family_id=?", id, family);
        if (rows.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Invitation not found.");
        if (!role.equals("OWNER") && !user(a).equals(rows.getFirst().get("created_by")))
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only the creator or owner can revoke this invitation.");
        int changed = db.update("UPDATE family_invitations SET revoked_at=now() WHERE id=? AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at>now()", id);
        if (changed == 0) throw new ResponseStatusException(HttpStatus.CONFLICT, "Invitation is no longer pending.");
        access.audit(family, user(a), "INVITATION_REVOKED", "invitation", id);
    }
    @PostMapping("/invitations/accept") @Transactional
    Map<String, Object> accept(@Valid @RequestBody AcceptBody body, Authentication a) {
        String hash = Tokens.hash(body.token());
        var families = db.queryForList("SELECT family_id FROM family_invitations WHERE token_hash=?", UUID.class, hash);
        if (families.isEmpty()) throw invalidInvite();
        UUID family = families.getFirst(), actor = user(a);
        access.lock(family);
        var rows = db.queryForList("SELECT * FROM family_invitations WHERE token_hash=? AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at>now() FOR UPDATE", hash);
        if (rows.isEmpty()) throw invalidInvite();
        var invitation = rows.getFirst();
        String email = db.queryForObject("SELECT email FROM users WHERE id=?", String.class, actor);
        if (!invitation.get("invited_email").equals(email))
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Sign in using the email address this invitation was sent to.");
        UUID creator = (UUID) invitation.get("created_by");
        if (creator == null) throw invalidInvite();
        String creatorRole = access.admin(family, creator);
        if (invitation.get("invited_role").equals("ADMIN") && !creatorRole.equals("OWNER")) throw invalidInvite();
        var current = db.queryForList("SELECT status FROM family_members WHERE family_id=? AND user_id=?", String.class, family, actor);
        if (!current.isEmpty() && current.getFirst().equals("ACTIVE"))
            throw new ResponseStatusException(HttpStatus.CONFLICT, "You are already a member.");
        db.update("""
            INSERT INTO family_members(family_id,user_id,role,joined_at) VALUES (?,?,?,now())
            ON CONFLICT(family_id,user_id) DO UPDATE SET role=EXCLUDED.role,status='ACTIVE',joined_at=now()
            """, family, actor, invitation.get("invited_role"));
        db.update("UPDATE family_invitations SET accepted_at=now() WHERE id=?", invitation.get("id"));
        access.audit(family, actor, "INVITATION_ACCEPTED", "invitation", (UUID) invitation.get("id"));
        return Map.of("familyId", family);
    }
    private ResponseStatusException invalidInvite() {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invitation is invalid, expired or no longer available.");
    }
    @GetMapping("/families/{family}/audit")
    List<Map<String, Object>> audit(@PathVariable UUID family, Authentication a) {
        access.admin(family, user(a));
        return db.queryForList("""
            SELECT l.id,l.action,l.resource_type AS "resourceType",l.resource_id AS "resourceId",
              l.created_at AS "createdAt",u.full_name AS "actorName"
            FROM audit_logs l LEFT JOIN users u ON u.id=l.actor_user_id
            WHERE l.family_id=? ORDER BY l.created_at DESC,l.id LIMIT 100
            """, family);
    }
}
