package com.kinward;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.zonky.test.db.postgres.embedded.EmbeddedPostgres;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.*;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import java.io.IOException;
import java.util.*;
import java.util.concurrent.*;
import static org.assertj.core.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;

/** Exercises HTTP security, application transactions and Flyway against real PostgreSQL. */
@SpringBootTest
@AutoConfigureMockMvc
class ApiIntegrationTest {
    static final EmbeddedPostgres POSTGRES;
    static { try { POSTGRES = EmbeddedPostgres.builder().setServerConfig("unix_socket_directories", "").start(); } catch(IOException e) { throw new ExceptionInInitializerError(e); } }
    @DynamicPropertySource static void database(DynamicPropertyRegistry r) {
        r.add("spring.datasource.url", () -> POSTGRES.getJdbcUrl("postgres", "postgres"));
        r.add("spring.datasource.username", () -> "postgres");
        r.add("spring.datasource.password", () -> "");
        r.add("app.secure-cookies", () -> "false");
        r.add("app.auth-rate-limit", () -> "2000");
    }
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired JdbcTemplate db;
    record Client(String id, String email, Cookie session, Cookie csrfCookie, String csrf) {}
    record Csrf(Cookie cookie, String token) {}
    @BeforeEach void clear() { db.execute("TRUNCATE users CASCADE"); }
    private Csrf csrf() throws Exception {
        var r = mvc.perform(get("/api/v1/auth/csrf")).andReturn().getResponse();
        assertThat(r.getStatus()).isEqualTo(200);
        return new Csrf(r.getCookie("XSRF-TOKEN"), json.readTree(r.getContentAsString()).get("token").asText());
    }
    private Client register(String email) throws Exception {
        var c = csrf();
        var response = mvc.perform(post("/api/v1/auth/register").cookie(c.cookie).header("X-XSRF-TOKEN", c.token)
            .contentType("application/json").content(json.writeValueAsString(Map.of("email",email,"fullName","Test Person","password","correct-horse-battery")))).andReturn().getResponse();
        assertThat(response.getStatus()).isEqualTo(201);
        var session = response.getCookie("kinward_session");
        assertThat(session.isHttpOnly()).isTrue();
        assertThat(response.getHeader("Set-Cookie")).contains("SameSite=Strict");
        return new Client(json.readTree(response.getContentAsString()).get("id").asText(), email, session, c.cookie, c.token);
    }
    private MvcResult call(Client client, String method, String path, Object data) throws Exception {
        MockHttpServletRequestBuilder request = switch(method) {
            case "POST" -> post("/api/v1" + path);
            case "PATCH" -> patch("/api/v1" + path);
            case "DELETE" -> delete("/api/v1" + path);
            default -> get("/api/v1" + path);
        };
        request.cookie(client.session,client.csrfCookie).header("X-XSRF-TOKEN",client.csrf);
        if(data!=null) request.contentType("application/json").content(json.writeValueAsString(data));
        return mvc.perform(request).andReturn();
    }
    private JsonNode ok(MvcResult result, int status) throws Exception {
        assertThat(result.getResponse().getStatus()).as(result.getResponse().getContentAsString()).isEqualTo(status);
        return status == 204 ? json.nullNode() : json.readTree(result.getResponse().getContentAsString());
    }
    private String family(Client owner) throws Exception {
        return ok(call(owner,"POST","/families", Map.of("name","Test Family")),201).get("id").asText();
    }
    private JsonNode invite(Client actor,String family,String email,String role) throws Exception {
        return ok(call(actor,"POST","/families/"+family+"/invitations",Map.of("email",email,"role",role)),201);
    }
    private void join(Client owner,Client target,String family,String role) throws Exception {
        String token=invite(owner,family,target.email,role).get("token").asText();
        ok(call(target,"POST","/invitations/accept",Map.of("token",token)),200);
    }
    @Test void registrationUsesHashedPasswordsAndOpaqueSessions() throws Exception {
        var user=register("one@example.com");
        String password=db.queryForObject("SELECT password_hash FROM users",String.class);
        assertThat(password).startsWith("$2a$12$").doesNotContain("correct-horse");
        assertThat(db.queryForObject("SELECT token_hash FROM auth_sessions",String.class)).isEqualTo(Tokens.hash(user.session.getValue()));
        var authenticatedRead = call(user,"GET","/auth/me",null);
        ok(authenticatedRead,200);
        assertThat(authenticatedRead.getResponse().getCookie("XSRF-TOKEN")).isNull();
        ok(call(user,"POST","/auth/logout",null),204);
        ok(call(user,"GET","/auth/me",null),401);
    }
    @Test void csrfIsRequiredEvenOnLogin() throws Exception {
        assertThat(mvc.perform(post("/api/v1/auth/login").contentType("application/json").content("{}")).andReturn().getResponse().getStatus()).isEqualTo(403);
        var user=register("one@example.com");
        assertThat(mvc.perform(post("/api/v1/families").cookie(user.session).contentType("application/json").content("{\"name\":\"Test\"}")).andReturn().getResponse().getStatus()).isEqualTo(403);
    }
    @Test void loginRotatesSessionAndExpiredSessionsFail() throws Exception {
        var user=register("one@example.com");
        var result=call(user,"POST","/auth/login",Map.of("email","ONE@example.com","password","correct-horse-battery"));
        ok(result,200);
        assertThat(result.getResponse().getCookie("kinward_session").getValue()).isNotEqualTo(user.session.getValue());
        ok(call(user,"GET","/auth/me",null),401);
        var current=new Client(user.id,user.email,result.getResponse().getCookie("kinward_session"),user.csrfCookie,user.csrf);
        db.update("UPDATE auth_sessions SET expires_at=now()-interval '1 minute'");
        ok(call(current,"GET","/auth/me",null),401);
    }
    @Test void invalidCredentialsAndDuplicateEmailsAreHandled() throws Exception {
        var user=register("one@example.com");
        ok(call(user,"POST","/auth/login",Map.of("email",user.email,"password","incorrect-password")),401);
        ok(call(user,"POST","/auth/login",Map.of("email","missing@example.com","password","incorrect-password")),401);
        ok(call(user,"POST","/auth/register",Map.of("email","ONE@example.com","password","correct-horse-battery","fullName","Other")),409);
        ok(call(user,"POST","/auth/register",Map.of("email","two@example.com","password","😀".repeat(24),"fullName","Other")),400);
    }
    @Test void invitationIsHashedEmailBoundAndSingleUse() throws Exception {
        var owner=register("owner@example.com");var target=register("target@example.com");var outsider=register("other@example.com");
        String f=family(owner);var invitation=invite(owner,f,target.email,"ADMIN");String token=invitation.get("token").asText();
        assertThat(db.queryForObject("SELECT token_hash FROM family_invitations",String.class)).isEqualTo(Tokens.hash(token));
        assertThat(ok(call(owner,"GET","/families/"+f+"/invitations",null),200).toString()).doesNotContain(token).doesNotContain("token_hash");
        ok(call(outsider,"POST","/invitations/accept",Map.of("token",token)),403);
        ok(call(target,"POST","/invitations/accept",Map.of("token",token)),200);
        ok(call(target,"POST","/invitations/accept",Map.of("token",token)),400);
        assertThat(ok(call(target,"GET","/families",null),200).get(0).get("role").asText()).isEqualTo("ADMIN");
    }
    @Test void expiredAndRevokedInvitationsCannotBeAccepted() throws Exception {
        var owner=register("owner@example.com");var target=register("target@example.com");String f=family(owner);
        var expired=invite(owner,f,target.email,"MEMBER");
        db.update("UPDATE family_invitations SET expires_at=now()-interval '1 minute'");
        ok(call(target,"POST","/invitations/accept",Map.of("token",expired.get("token").asText())),400);
        var revoked=invite(owner,f,target.email,"MEMBER");
        ok(call(owner,"DELETE","/families/"+f+"/invitations/"+revoked.get("id").asText(),null),204);
        ok(call(target,"POST","/invitations/accept",Map.of("token",revoked.get("token").asText())),400);
    }
    @Test void tenantIsolationCoversEveryFamilyResource() throws Exception {
        var owner=register("owner@example.com");var outsider=register("outsider@example.com");String f=family(owner);
        assertThat(ok(call(outsider,"GET","/families",null),200)).isEmpty();
        for(String resource:List.of("members","invitations","audit","devices","policies"))
            ok(call(outsider,"GET","/families/"+f+"/"+resource,null),403);
        ok(call(outsider,"POST","/families/"+f+"/invitations",Map.of("email","x@example.com","role","MEMBER")),403);
    }
    @Test void adminCanInviteMembersButCannotEscalateRolesOrRemovePeople() throws Exception {
        var owner=register("owner@example.com");var admin=register("admin@example.com");var member=register("member@example.com");String f=family(owner);
        join(owner,admin,f,"ADMIN");join(admin,member,f,"MEMBER");
        ok(call(admin,"POST","/families/"+f+"/invitations",Map.of("email","another@example.com","role","ADMIN")),403);
        ok(call(admin,"PATCH","/families/"+f+"/members/"+member.id,Map.of("role","ADMIN")),403);
        ok(call(admin,"DELETE","/families/"+f+"/members/"+member.id,null),403);
        ok(call(member,"POST","/families/"+f+"/invitations",Map.of("email","another@example.com","role","MEMBER")),403);
        ok(call(member,"GET","/families/"+f+"/audit",null),403);
    }
    @Test void ownerCannotBeDemotedOrRemovedAndDemotionRevokesInvites() throws Exception {
        var owner=register("owner@example.com");var admin=register("admin@example.com");var target=register("target@example.com");String f=family(owner);
        join(owner,admin,f,"ADMIN");var invitation=invite(admin,f,target.email,"MEMBER");
        ok(call(owner,"PATCH","/families/"+f+"/members/"+owner.id,Map.of("role","MEMBER")),409);
        ok(call(owner,"DELETE","/families/"+f+"/members/"+owner.id,null),409);
        ok(call(owner,"PATCH","/families/"+f+"/members/"+admin.id,Map.of("role","MEMBER")),204);
        ok(call(target,"POST","/invitations/accept",Map.of("token",invitation.get("token").asText())),400);
        ok(call(admin,"GET","/families/"+f+"/invitations",null),403);
    }
    @Test void duplicateInvitationsAndExistingMembersAreRejected() throws Exception {
        var owner=register("owner@example.com");var target=register("target@example.com");String f=family(owner);
        var invite=invite(owner,f,target.email,"MEMBER");
        ok(call(owner,"POST","/families/"+f+"/invitations",Map.of("email",target.email,"role","MEMBER")),409);
        ok(call(target,"POST","/invitations/accept",Map.of("token",invite.get("token").asText())),200);
        ok(call(owner,"POST","/families/"+f+"/invitations",Map.of("email",target.email,"role","MEMBER")),409);
    }
    @Test void simultaneousAcceptHasExactlyOneWinner() throws Exception {
        var owner=register("owner@example.com");var target=register("target@example.com");String f=family(owner);
        String token=invite(owner,f,target.email,"MEMBER").get("token").asText();
        try(var executor=Executors.newFixedThreadPool(2)) {
            Callable<Integer> task=() -> call(target,"POST","/invitations/accept",Map.of("token",token)).getResponse().getStatus();
            var futures=executor.invokeAll(List.of(task,task));
            assertThat(List.of(futures.get(0).get(),futures.get(1).get())).containsExactlyInAnyOrder(200,400);
        }
        assertThat(db.queryForObject("SELECT count(*) FROM family_members WHERE family_id=?::uuid",Integer.class,f)).isEqualTo(2);
    }
    @Test void membersCanWithdrawConsentButOnlyManagersCanArchiveRecords() throws Exception {
        var owner=register("owner@example.com");var member=register("member@example.com");String f=family(owner);join(owner,member,f,"MEMBER");
        ok(call(member,"POST","/families/"+f+"/devices",Map.of("deviceName","Phone","platform","ANDROID","consentConfirmed",false)),400);
        ok(call(member,"POST","/families/"+f+"/devices",Map.of("deviceName","Phone","platform","ANDROID")),400);
        String device=ok(call(member,"POST","/families/"+f+"/devices",Map.of("deviceName","Phone","platform","ANDROID","consentConfirmed",true)),201).get("id").asText();
        ok(call(member,"DELETE","/families/"+f+"/devices/"+device,null),403);
        ok(call(owner,"POST","/families/"+f+"/devices/"+device+"/withdraw-consent",null),404);
        ok(call(member,"POST","/families/"+f+"/devices/"+device+"/withdraw-consent",null),204);
        assertThat(ok(call(member,"GET","/families/"+f+"/devices",null),200).get(0).get("managementStatus").asText()).isEqualTo("REVOKED");
        ok(call(owner,"DELETE","/families/"+f+"/devices/"+device,null),204);
        assertThat(db.queryForObject("SELECT count(*) FROM device_consents WHERE revoked_at IS NOT NULL",Integer.class)).isEqualTo(1);
        assertThat(ok(call(member,"GET","/families/"+f+"/devices",null),200)).isEmpty();
    }
    @Test void leavingRevokesConsentAndRejoiningDoesNotRestoreIt() throws Exception {
        var owner=register("owner@example.com");var member=register("member@example.com");String f=family(owner);join(owner,member,f,"MEMBER");
        ok(call(member,"POST","/families/"+f+"/devices",Map.of("deviceName","Phone","platform","IOS","consentConfirmed",true)),201);
        ok(call(member,"DELETE","/families/"+f+"/members/"+member.id,null),403);
        ok(call(member,"POST","/families/"+f+"/leave-requests",null),204);
        ok(call(member,"POST","/families/"+f+"/leave-requests",null),204);
        assertThat(ok(call(member,"GET","/families/"+f+"/members",null),200).get(1).get("leaveRequested").asBoolean()).isTrue();
        assertThat(db.queryForObject("SELECT count(*) FROM audit_logs WHERE action='MEMBER_LEAVE_REQUESTED'",Integer.class)).isEqualTo(1);
        ok(call(owner,"DELETE","/families/"+f+"/members/"+member.id,null),204);
        ok(call(member,"GET","/families/"+f+"/devices",null),403);
        assertThat(db.queryForObject("SELECT count(*) FROM device_consents WHERE revoked_at IS NOT NULL",Integer.class)).isEqualTo(1);
        join(owner,member,f,"MEMBER");
        assertThat(ok(call(member,"GET","/families/"+f+"/devices",null),200).get(0).get("managementStatus").asText()).isEqualTo("REVOKED");
    }
    @Test void policyWritesNeedAdminAndRulesAreValidated() throws Exception {
        var owner=register("owner@example.com");var member=register("member@example.com");String f=family(owner);join(owner,member,f,"MEMBER");
        var payload=Map.of("name","Browsing","rules",Map.of("adultContent","BLOCK","malware","BLOCK","phishing","BLOCK","gambling","ALLOW"));
        ok(call(member,"POST","/families/"+f+"/policies",payload),403);
        ok(call(owner,"POST","/families/"+f+"/policies",Map.of("name","Bad","rules",Map.of("hiddenMonitoring",true))),400);
        ok(call(owner,"POST","/families/"+f+"/policies",payload),201);
        var policies=ok(call(member,"GET","/families/"+f+"/policies",null),200);
        assertThat(policies.get(0).get("rules").get("gambling").asText()).isEqualTo("ALLOW");
    }
    @Test void failedAuditRollsBackFamilyAndMembership() throws Exception {
        var owner=register("owner@example.com");
        db.execute("ALTER TABLE audit_logs ADD CONSTRAINT test_fail_audit CHECK(action <> 'FAMILY_CREATED')");
        try {
            ok(call(owner,"POST","/families",Map.of("name","Must roll back")),409);
            assertThat(db.queryForObject("SELECT count(*) FROM families",Integer.class)).isZero();
            assertThat(db.queryForObject("SELECT count(*) FROM family_members",Integer.class)).isZero();
        } finally { db.execute("ALTER TABLE audit_logs DROP CONSTRAINT test_fail_audit"); }
    }
    @Test void malformedIdsAndUnknownFieldsReturn400() throws Exception {
        var owner=register("owner@example.com");
        ok(call(owner,"GET","/families/not-a-uuid/members",null),400);
        ok(call(owner,"POST","/families",Map.of("name","Test","owner_user_id",UUID.randomUUID().toString())),400);
    }
    @Test void rateLimiterStopsRepeatedAttempts() {
        var limiter=new AuthRateLimiter(2);
        limiter.check("local");limiter.check("local");
        assertThatThrownBy(() -> limiter.check("local")).isInstanceOf(org.springframework.web.server.ResponseStatusException.class)
            .hasMessageContaining("429");
        assertThatCode(() -> limiter.check("other")).doesNotThrowAnyException();
    }
}
