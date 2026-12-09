package de.oopexpert.checkit.application;

import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.CheckProfileRepositoryPort;
import de.oopexpert.checkit.QualityElementTypeRepositoryPort;
import de.oopexpert.checkit.domain.CheckProfileName;
import de.oopexpert.checkit.domain.ClientRef;
import de.oopexpert.checkit.domain.NotFoundException;
import de.oopexpert.checkit.domain.QualityElementType;
import de.oopexpert.checkit.domain.QualityElementTypeAlreadyExistsException;
import de.oopexpert.checkit.domain.QualityElementTypeName;
import de.oopexpert.oopdi.annotation.Injectable;
import java.util.List;

@Injectable
public class QualityElementTypeService {
    private final CheckProfileRepositoryPort profiles;
    private final QualityElementTypeRepositoryPort types;
    private final AuthenticationPort authentication;

    public QualityElementTypeService(CheckProfileRepositoryPort profiles, QualityElementTypeRepositoryPort types,
            AuthenticationPort authentication) {
        this.profiles = profiles;
        this.types = types;
        this.authentication = authentication;
    }

    public List<QualityElementTypeView> list(ClientRef client, String profileName) {
        return listWithProfile(client, profileName).qualityElementTypes();
    }

    public QualityElementTypeListView listWithProfile(ClientRef client, String profileName) {
        var profile = profiles.findByNameKey(client.id(), CheckProfileName.lookupKey(profileName))
                .orElseThrow(() -> new NotFoundException("PROFILE_NOT_FOUND"));
        return listWithProfile(client, profile.id(), profile.name().value());
    }

    private QualityElementTypeListView listWithProfile(ClientRef client, long profileId, String profileName) {
        List<QualityElementTypeView> listedTypes = types.findAllByProfile(client.id(), profileId).stream()
                .sorted(GermanOrder.comparator(type -> type.name().value()))
                .map(QualityElementTypeService::view)
                .toList();
        return new QualityElementTypeListView(profileName, listedTypes);
    }

    public QualityElementTypeView create(ClientRef client, String profileName, String rawName) {
        QualityElementTypeName name = QualityElementTypeName.from(rawName);
        long profileId = profileId(client, profileName);
        return create(client, profileId, name);
    }

    public long resolveProfileId(ClientRef client, String profileName) {
        return profileId(client, profileName);
    }

    public QualityElementTypeView create(ClientRef client, long profileId, String rawName) {
        QualityElementTypeName name = QualityElementTypeName.from(rawName);
        return create(client, profileId, name);
    }

    private QualityElementTypeView create(ClientRef client, long profileId, QualityElementTypeName name) {
        if (types.findByNameKey(client.id(), profileId, name.key()).isPresent()) {
            throw new QualityElementTypeAlreadyExistsException();
        }
        return view(types.create(client.id(), profileId, name, authentication.currentUser().username()));
    }

    private long profileId(ClientRef client, String profileName) {
        return profiles.findByNameKey(client.id(), CheckProfileName.lookupKey(profileName))
                .map(profile -> profile.id())
                .orElseThrow(() -> new NotFoundException("PROFILE_NOT_FOUND"));
    }

    private static QualityElementTypeView view(QualityElementType type) {
        return new QualityElementTypeView(type.name().value(), type.version());
    }

    public record QualityElementTypeView(String name, long version) { }
    public record QualityElementTypeListView(String profileName, List<QualityElementTypeView> qualityElementTypes) { }
}
