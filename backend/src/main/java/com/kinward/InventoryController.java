package com.kinward;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import java.util.*;

@RestController
@RequestMapping("/api/v1/families/{family}")
class InventoryController {
    record DeviceBody(@NotBlank @Size(max=150) String deviceName, @NotNull @Pattern(regexp="ANDROID|IOS") String platform,
                      @NotNull @AssertTrue Boolean consentConfirmed) {}
    record Rules(@NotNull @Pattern(regexp="BLOCK|ALLOW") String adultContent,
                 @NotNull @Pattern(regexp="BLOCK|ALLOW") String malware,
                 @NotNull @Pattern(regexp="BLOCK|ALLOW") String phishing,
                 @NotNull @Pattern(regexp="BLOCK|ALLOW") String gambling) {}
    record PolicyBody(@NotBlank @Size(max=150) String name, @NotNull @Valid Rules rules) {}
    private final JdbcTemplate db;
    private final FamilyAccess access;
    private final ObjectMapper json;
    InventoryController(JdbcTemplate db, FamilyAccess access, ObjectMapper json) { this.db=db; this.access=access; this.json=json; }
    private UUID user(Authentication a) { return UUID.fromString(a.getName()); }
    @GetMapping("/devices")
    List<Map<String,Object>> devices(@PathVariable UUID family, Authentication a) {
        access.member(family, user(a));
        return db.queryForList("SELECT id,user_id AS \"userId\",device_name AS \"deviceName\",platform,management_status AS \"managementStatus\" FROM devices WHERE family_id=? AND archived_at IS NULL ORDER BY created_at DESC", family);
    }
    @PostMapping("/devices") @ResponseStatus(HttpStatus.CREATED) @Transactional
    Map<String,Object> add(@PathVariable UUID family, @Valid @RequestBody DeviceBody body, Authentication a) {
        access.lock(family);
        UUID actor=user(a), id=UUID.randomUUID();
        access.member(family, actor);
        db.update("INSERT INTO devices(id,family_id,user_id,device_name,platform,enrollment_mode,management_status) VALUES (?,?,?,?,?,'CONSENTED_INVENTORY','PENDING')", id,family,actor,body.deviceName().strip(),body.platform());
        db.update("INSERT INTO device_consents(device_id,user_id,consent_version,consent_scope,granted_at) VALUES (?,?,'0.2','{\"inventoryOnly\":true}'::jsonb,now())", id,actor);
        access.audit(family, actor, "DEVICE_REGISTERED", "device", id);
        return Map.of("id",id,"managementStatus","PENDING");
    }
    @PostMapping("/devices/{device}/withdraw-consent") @ResponseStatus(HttpStatus.NO_CONTENT) @Transactional
    void revoke(@PathVariable UUID family, @PathVariable UUID device, Authentication a) {
        access.lock(family);
        access.member(family,user(a));
        int changed=db.update("UPDATE devices SET revoked_at=now(),management_status='REVOKED' WHERE id=? AND family_id=? AND user_id=? AND revoked_at IS NULL AND archived_at IS NULL",device,family,user(a));
        if(changed==0) throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Active device owned by you was not found.");
        db.update("UPDATE device_consents SET revoked_at=now() WHERE device_id=? AND revoked_at IS NULL",device);
        access.audit(family,user(a),"DEVICE_CONSENT_REVOKED","device",device);
    }
    @DeleteMapping("/devices/{device}") @ResponseStatus(HttpStatus.NO_CONTENT) @Transactional
    void archive(@PathVariable UUID family, @PathVariable UUID device, Authentication a) {
        access.lock(family);
        access.admin(family,user(a));
        int changed=db.update("UPDATE devices SET archived_at=now(),revoked_at=COALESCE(revoked_at,now()),management_status='REVOKED' WHERE id=? AND family_id=? AND archived_at IS NULL",device,family);
        if(changed==0) throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Device record not found.");
        db.update("UPDATE device_consents SET revoked_at=now() WHERE device_id=? AND revoked_at IS NULL",device);
        access.audit(family,user(a),"DEVICE_RECORD_ARCHIVED","device",device);
    }
    @GetMapping("/policies")
    List<Map<String,Object>> policies(@PathVariable UUID family, Authentication a) {
        access.member(family,user(a));
        return db.query("""
            SELECT p.id,p.name,v.version_number,v.rules::text FROM policies p
            JOIN LATERAL (SELECT version_number,rules FROM policy_versions WHERE policy_id=p.id ORDER BY version_number DESC LIMIT 1) v ON true
            WHERE p.family_id=? ORDER BY p.created_at DESC
            """, (rs,n) -> {
                try { return Map.<String,Object>of("id",rs.getObject(1),"name",rs.getString(2),"version",rs.getInt(3),"rules",json.readTree(rs.getString(4))); }
                catch(JsonProcessingException e) { throw new IllegalStateException(e); }
            },family);
    }
    @PostMapping("/policies") @ResponseStatus(HttpStatus.CREATED) @Transactional
    Map<String,Object> policy(@PathVariable UUID family,@Valid @RequestBody PolicyBody body,Authentication a) throws JsonProcessingException {
        access.lock(family);
        UUID actor=user(a),id=UUID.randomUUID();
        access.admin(family,actor);
        db.update("INSERT INTO policies(id,family_id,name,created_by) VALUES (?,?,?,?)",id,family,body.name().strip(),actor);
        db.update("INSERT INTO policy_versions(policy_id,version_number,rules,created_by) VALUES (?,1,?::jsonb,?)",id,json.writeValueAsString(body.rules()),actor);
        access.audit(family,actor,"POLICY_CREATED","policy",id);
        return Map.of("id",id,"enforcement","NOT_CONNECTED");
    }
}
