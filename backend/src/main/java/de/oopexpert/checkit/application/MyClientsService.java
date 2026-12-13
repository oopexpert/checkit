package de.oopexpert.checkit.application;

import de.oopexpert.checkit.ClientAccessPort;
import de.oopexpert.checkit.ClientRepositoryPort;
import de.oopexpert.checkit.domain.client.ClientRef;
import de.oopexpert.checkit.domain.client.ClientRole;
import de.oopexpert.oopdi.annotation.Injectable;
import java.util.List;
import java.util.Map;

@Injectable
public class MyClientsService {
    private final ClientContextResolver contexts;
    private final ClientAccessPort access;
    private final ClientRepositoryPort clients;

    public MyClientsService(ClientContextResolver contexts, ClientAccessPort access, ClientRepositoryPort clients) {
        this.contexts = contexts;
        this.access = access;
        this.clients = clients;
    }

    public List<MyClientView> list() {
        contexts.requireNonAdministrator();
        Map<Long, ClientRole> roles = access.myClientRoles();
        return clients.findByIds(roles.keySet()).stream()
                .sorted(GermanOrder.comparator(client -> client.name().value()))
                .map(client -> new MyClientView(client.name().value(), roles.get(client.id())))
                .toList();
    }

    public MyClientView find(String rawName) {
        ClientRef client = contexts.forMember(rawName);
        return new MyClientView(client.name(), client.role());
    }

    public record MyClientView(String name, ClientRole role) { }
}
