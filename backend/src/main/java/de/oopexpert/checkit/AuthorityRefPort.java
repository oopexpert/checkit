package de.oopexpert.checkit;

import de.oopexpert.oopdi.annotation.Injectable;
import de.oopexpert.checkit.domain.client.AuthorityReference;
import java.util.Map;

@Injectable(profiles = "port")
public class AuthorityRefPort {
    public AuthorityRefPort() { }

    public Map<String, AuthorityReference> findAll() { throw new UnsupportedOperationException(); }
    public void complete(Map<String, AuthorityReference> references) { throw new UnsupportedOperationException(); }

}
