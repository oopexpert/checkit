package de.oopexpert.checkit.application;

import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.CheckProfileRepositoryPort;
import de.oopexpert.checkit.QualityElementTypeRepositoryPort;
import de.oopexpert.checkit.domain.profile.CheckProfileName;
import de.oopexpert.checkit.domain.client.ClientRef;
import de.oopexpert.checkit.domain.shared.NotFoundException;
import de.oopexpert.checkit.domain.profile.QualityElementType;
import de.oopexpert.checkit.domain.profile.QualityElementTypeAlreadyExistsException;
import de.oopexpert.checkit.domain.profile.QualityElementTypeName;
import de.oopexpert.checkit.domain.shared.VersionConflictException;
import de.oopexpert.oopdi.annotation.Injectable;
import java.util.List;
import de.oopexpert.checkit.domain.shared.ErrorCodes;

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
                .orElseThrow(() -> new NotFoundException(ErrorCodes.PROFILE_NOT_FOUND));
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

    public QualityElementTypeView get(ClientRef client, String profileName, String typeName) {
        long profileId = profileId(client, profileName);
        return view(findType(client, profileId, typeName));
    }

    public QualityElementTypeView rename(ClientRef client, String profileName, String typePath,
            String rawName, long expectedVersion) {
        long profileId = profileId(client, profileName);
        return rename(client, profileId, typePath, rawName, expectedVersion);
    }

    public QualityElementTypeView rename(ClientRef client, long profileId, String typePath,
            String rawName, long expectedVersion) {
        QualityElementType current = findType(client, profileId, typePath);
        QualityElementTypeName name = QualityElementTypeName.from(rawName);
        if (current.name().value().equals(name.value())) return view(current);
        if (current.version() != expectedVersion) throw new VersionConflictException();
        types.findByNameKey(client.id(), profileId, name.key()).filter(other -> other.id() != current.id())
                .ifPresent(other -> { throw new QualityElementTypeAlreadyExistsException(); });
        return view(types.rename(client.id(), profileId, current.id(), name,
                authentication.currentUser().username(), expectedVersion));
    }

    public void delete(ClientRef client, String profileName, String typeName) {
        long profileId = profileId(client, profileName);
        QualityElementType type = findType(client, profileId, typeName);
        ReferenceConflicts.deleteOrConflict(() -> types.delete(client.id(), profileId, type.id()),
                () -> types.findQualityElementLabelsUsing(client.id(), profileId, type.id()),
                ErrorCodes.QUALITY_ELEMENT_TYPE_IN_USE, "QUALITY_ELEMENT");
    }

    private QualityElementType findType(ClientRef client, long profileId, String typeName) {
        return types.findByNameKey(client.id(), profileId, QualityElementTypeName.lookupKey(typeName))
                .filter(type -> type.name().value().equals(typeName))
                .orElseThrow(() -> new NotFoundException(ErrorCodes.QUALITY_ELEMENT_TYPE_NOT_FOUND));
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
                .orElseThrow(() -> new NotFoundException(ErrorCodes.PROFILE_NOT_FOUND));
    }

    private static QualityElementTypeView view(QualityElementType type) {
        return new QualityElementTypeView(type.name().value(), type.version());
    }

    public record QualityElementTypeView(String name, long version) { }
    public record QualityElementTypeListView(String profileName, List<QualityElementTypeView> qualityElementTypes) { }
}
