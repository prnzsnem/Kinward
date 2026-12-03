package com.kinward;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;
import java.util.UUID;

@Component
class FamilyAccess {
    private final JdbcTemplate db;
    FamilyAccess(JdbcTemplate db) { this.db = db; }
    String member(UUID family, UUID user) {
        var roles = db.queryForList("SELECT role FROM family_members WHERE family_id=? AND user_id=? AND status='ACTIVE'", String.class, family, user);
        if (roles.isEmpty()) throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Active family membership is required.");
        return roles.getFirst();
    }
    String admin(UUID family, UUID user) {
        String role = member(family, user);
        if (role.equals("MEMBER")) throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Administrator permission is required.");
        return role;
    }
    void owner(UUID family, UUID user) {
        if (!member(family, user).equals("OWNER")) throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only the family owner can do this.");
    }
    // All family mutations use the same lock order, including invitation acceptance.
    void lock(UUID family) {
        if (db.queryForList("SELECT id FROM families WHERE id=? FOR UPDATE", UUID.class, family).isEmpty())
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Family not found.");
    }
    void audit(UUID family, UUID actor, String action, String type, UUID resource) {
        db.update("INSERT INTO audit_logs(family_id,actor_user_id,action,resource_type,resource_id) VALUES (?,?,?,?,?)", family, actor, action, type, resource);
    }
}
