package com.kinward;

import java.net.URI;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.MailException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Component;

@Component
class InvitationEmail {
    private final JavaMailSender sender;
    private final String from;
    private final String origin;

    InvitationEmail(ObjectProvider<JavaMailSender> mail,
                    @Value("${app.invitation-mail-from:}") String from,
                    @Value("${app.invitation-origin:}") String origin) {
        this.sender = mail.getIfAvailable();
        this.from = from;
        if (!origin.isBlank()) {
            URI url = URI.create(origin);
            if (!"https".equalsIgnoreCase(url.getScheme()) || url.getHost() == null
                || url.getRawUserInfo() != null || url.getRawQuery() != null || url.getRawFragment() != null
                || !url.getRawPath().matches("/?")) {
                throw new IllegalArgumentException("Invitation origin must be an HTTPS origin.");
            }
        }
        this.origin = origin.replaceFirst("/$", "");
    }

    String deliver(String recipient, String token) {
        if (sender == null || from.isBlank() || origin.isBlank()) return "MANUAL";
        var message = new SimpleMailMessage();
        message.setFrom(from);
        message.setTo(recipient);
        message.setSubject("Join a family on Kinward");
        message.setText("Sign in with this email address to review and accept the invitation.\n\n"
            + origin + "/#invite=" + token + "\n\nInvitation code: " + token
            + "\nThis invitation expires in 48 hours.");
        try {
            sender.send(message);
            return "SENT";
        } catch (MailException ex) {
            return "FAILED";
        }
    }
}
