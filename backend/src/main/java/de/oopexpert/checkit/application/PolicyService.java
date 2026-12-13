package de.oopexpert.checkit.application;

import de.oopexpert.checkit.domain.identity.PasswordPolicy;
import de.oopexpert.checkit.domain.identity.Username;
import de.oopexpert.oopdi.annotation.Injectable;

@Injectable
public class PolicyService {

    public PolicyService() {
    }

    public Policy policies() {
        return new Policy(
                new UsernamePolicy(Username.MIN_LENGTH, Username.MAX_LENGTH, Username.PATTERN),
                new PasswordPolicyView(PasswordPolicy.MIN_LENGTH, PasswordPolicy.MAX_LENGTH));
    }

    public record Policy(UsernamePolicy username, PasswordPolicyView password) {}
    public record UsernamePolicy(int minLength, int maxLength, String pattern) {}
    public record PasswordPolicyView(int minLength, int maxLength) {}
}
