package de.oopexpert.checkit.application;

import de.oopexpert.checkit.AuthenticationPort;
import de.oopexpert.checkit.CheckProfileRepositoryPort;
import de.oopexpert.checkit.QualityElementRepositoryPort;
import de.oopexpert.checkit.domain.profile.CheckProfileName;
import de.oopexpert.checkit.domain.client.ClientRef;
import de.oopexpert.checkit.domain.shared.NotFoundException;
import de.oopexpert.checkit.domain.profile.QualityElement;
import de.oopexpert.checkit.domain.profile.QualityElementMatrix;
import de.oopexpert.checkit.domain.profile.QualityElementTypeName;
import de.oopexpert.oopdi.annotation.Injectable;
import java.util.List;
import de.oopexpert.checkit.domain.shared.ErrorCodes;

@Injectable
public class QualityElementService {
    private final CheckProfileRepositoryPort profiles;
    private final QualityElementRepositoryPort elements;
    private final AuthenticationPort authentication;

    public QualityElementService(CheckProfileRepositoryPort profiles, QualityElementRepositoryPort elements,
            AuthenticationPort authentication) {
        this.profiles = profiles;
        this.elements = elements;
        this.authentication = authentication;
    }

    public MatrixView matrix(ClientRef client, String profileName) {
        long profileId = profileId(client, profileName);
        QualityElementMatrix matrix = elements.readMatrix(client.id(), profileId);
        List<QualityElementMatrix.Category> categories = matrix.categories().stream()
                .map(QualityElementService::sortedCategory)
                .sorted(GermanOrder.comparator(QualityElementMatrix.Category::name))
                .toList();
        List<String> types = GermanOrder.sort(matrix.qualityElementTypes());
        return new MatrixView(matrix.profileName(), types, categories);
    }

    public QualityElement create(ClientRef client, String profileName, String category, String checkElementType,
            String qualityElementType) {
        return create(client, profileId(client, profileName), category, checkElementType, qualityElementType);
    }

    public QualityElement create(ClientRef client, long profileId, String category, String checkElementType,
            String qualityElementType) {
        return elements.create(client.id(), profileId, QualityElementTypeName.from(qualityElementType), category,
                checkElementType, authentication.currentUser().username());
    }

    public void delete(ClientRef client, String profileName, String category, String checkElementType,
            String qualityElementType) {
        delete(client, profileId(client, profileName), category, checkElementType, qualityElementType);
    }

    public void delete(ClientRef client, long profileId, String category, String checkElementType,
            String qualityElementType) {
        elements.delete(client.id(), profileId, category, checkElementType,
                QualityElementTypeName.rehydrate(qualityElementType, QualityElementTypeName.lookupKey(qualityElementType)));
    }

    public long resolveProfileId(ClientRef client, String profileName) {
        return profileId(client, profileName);
    }

    private long profileId(ClientRef client, String profileName) {
        return profiles.findByNameKey(client.id(), CheckProfileName.lookupKey(profileName))
                .map(profile -> profile.id())
                .orElseThrow(() -> new NotFoundException(ErrorCodes.PROFILE_NOT_FOUND));
    }

    private static QualityElementMatrix.Category sortedCategory(QualityElementMatrix.Category category) {
        List<QualityElementMatrix.Row> rows = category.rows().stream()
                .map(row -> new QualityElementMatrix.Row(row.checkElementType(), row.unit(), GermanOrder.sort(row.selected())))
                .sorted(GermanOrder.comparator(QualityElementMatrix.Row::checkElementType))
                .toList();
        return new QualityElementMatrix.Category(category.name(), rows);
    }

    public record MatrixView(String profileName, List<String> qualityElementTypes,
            List<QualityElementMatrix.Category> categories) {
        public MatrixView {
            qualityElementTypes = List.copyOf(qualityElementTypes);
            categories = List.copyOf(categories);
        }
    }
}
