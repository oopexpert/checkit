package de.oopexpert.checkit;

import de.oopexpert.checkit.domain.schema.CategoryName;
import de.oopexpert.checkit.domain.schema.CategoryTypeUnknownException;
import de.oopexpert.checkit.domain.schema.CheckElementTypeName;
import de.oopexpert.checkit.domain.shared.NotFoundException;
import de.oopexpert.checkit.domain.profile.QualityElement;
import de.oopexpert.checkit.domain.profile.QualityElementAlreadyExistsException;
import de.oopexpert.checkit.domain.profile.QualityElementMatrix;
import de.oopexpert.checkit.domain.profile.QualityElementNotFoundException;
import de.oopexpert.checkit.domain.profile.QualityElementTypeName;
import de.oopexpert.checkit.domain.profile.QualityElementTypeUnknownException;
import de.oopexpert.oopdi.annotation.Injectable;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Injectable(profiles = "test")
public class FakeQualityElementRepository extends QualityElementRepositoryPort {
    private final Map<Cell, QualityElement> cells = new HashMap<>();
    private final List<String> calls = new ArrayList<>();
    private final Map<MatrixContext, QualityElementMatrix> matrices = new HashMap<>();

    public List<String> calls() { return List.copyOf(calls); }
    public void resetCalls() { calls.clear(); }
    public void reset() { cells.clear(); calls.clear(); matrices.clear(); }
    public void matrix(long clientId, long profileId, QualityElementMatrix matrix) {
        matrices.put(new MatrixContext(clientId, profileId), matrix);
        for (QualityElementMatrix.Category category : matrix.categories()) {
            for (QualityElementMatrix.Row row : category.rows()) {
                for (String type : row.selected()) {
                    Cell cell = new Cell(clientId, profileId, category.name(), row.checkElementType(), type);
                    cells.putIfAbsent(cell, new QualityElement(category.name(), row.checkElementType(), type,
                            OffsetDateTime.now(), "fixture"));
                }
            }
        }
    }
    public void selectCell(long clientId, long profileId, String category, String checkElementType,
            String qualityElementType, String actor) {
        cells.put(new Cell(clientId, profileId, category, checkElementType, qualityElementType),
                new QualityElement(category, checkElementType, qualityElementType, OffsetDateTime.now(), actor));
    }

    public void deleteByProfile(long clientId, long profileId) {
        cells.keySet().removeIf(cell -> cell.clientId() == clientId && cell.profileId() == profileId);
        matrices.remove(new MatrixContext(clientId, profileId));
    }

    @Override public QualityElementMatrix readMatrix(long clientId, long profileId) {
        calls.add("readMatrix");
        QualityElementMatrix matrix = matrices.get(new MatrixContext(clientId, profileId));
        if (matrix == null) throw new NotFoundException("PROFILE_NOT_FOUND");
        List<QualityElementMatrix.Category> categories = matrix.categories().stream().map(category -> {
            List<QualityElementMatrix.Row> rows = category.rows().stream().map(row -> {
                List<String> selected = new ArrayList<>();
                cells.keySet().stream().filter(cell -> cell.clientId() == clientId && cell.profileId() == profileId
                        && cell.category().equals(category.name()) && cell.checkElementType().equals(row.checkElementType()))
                        .map(Cell::qualityElementType).filter(type -> !selected.contains(type)).forEach(selected::add);
                return new QualityElementMatrix.Row(row.checkElementType(), row.unit(), selected);
            }).toList();
            return new QualityElementMatrix.Category(category.name(), rows);
        }).toList();
        return new QualityElementMatrix(matrix.profileName(), matrix.qualityElementTypes(), categories);
    }

    @Override public QualityElement create(long clientId, long profileId, QualityElementTypeName qualityElementTypeName,
            String categoryName, String checkElementTypeName, String actor) {
        calls.add("create");
        QualityElementMatrix matrix = matrices.get(new MatrixContext(clientId, profileId));
        if (matrix == null) throw new CategoryTypeUnknownException();
        QualityElementMatrix.Category category = matrix.categories().stream()
                .filter(item -> CategoryName.lookupKey(item.name()).equals(CategoryName.lookupKey(categoryName))).findFirst()
                .orElseThrow(CategoryTypeUnknownException::new);
        QualityElementMatrix.Row row = category.rows().stream()
                .filter(item -> CheckElementTypeName.lookupKey(item.checkElementType()).equals(CheckElementTypeName.lookupKey(checkElementTypeName)))
                .findFirst().orElseThrow(CategoryTypeUnknownException::new);
        String type = matrix.qualityElementTypes().stream()
                .filter(name -> QualityElementTypeName.lookupKey(name).equals(qualityElementTypeName.key())).findFirst()
                .orElseThrow(QualityElementTypeUnknownException::new);
        Cell cell = new Cell(clientId, profileId, category.name(), row.checkElementType(), type);
        if (cells.containsKey(cell)) throw new QualityElementAlreadyExistsException();
        QualityElement element = new QualityElement(category.name(), row.checkElementType(), type, OffsetDateTime.now(), actor);
        cells.put(cell, element);
        return element;
    }

    @Override public void delete(long clientId, long profileId, String categoryName, String checkElementTypeName,
            QualityElementTypeName qualityElementTypeName) {
        calls.add("delete");
        QualityElementMatrix matrix = matrices.get(new MatrixContext(clientId, profileId));
        if (matrix == null) throw new QualityElementNotFoundException();
        String category = matrix.categories().stream().filter(item -> CategoryName.lookupKey(item.name()).equals(CategoryName.lookupKey(categoryName)))
                .map(QualityElementMatrix.Category::name).findFirst().orElseThrow(QualityElementNotFoundException::new);
        String checkElementType = matrix.categories().stream().filter(item -> item.name().equals(category))
                .flatMap(item -> item.rows().stream())
                .filter(row -> CheckElementTypeName.lookupKey(row.checkElementType()).equals(CheckElementTypeName.lookupKey(checkElementTypeName)))
                .map(QualityElementMatrix.Row::checkElementType).findFirst().orElseThrow(QualityElementNotFoundException::new);
        String qualityElementType = matrix.qualityElementTypes().stream()
                .filter(name -> QualityElementTypeName.lookupKey(name).equals(qualityElementTypeName.key())).findFirst()
                .orElseThrow(QualityElementNotFoundException::new);
        Cell cell = new Cell(clientId, profileId, category, checkElementType, qualityElementType);
        if (cells.remove(cell) == null) throw new QualityElementNotFoundException();
    }

    @Override public long countByProfile(long clientId, long profileId) {
        calls.add("countByProfile");
        return cells.keySet().stream().filter(cell -> cell.clientId() == clientId && cell.profileId() == profileId).count();
    }

    @Override public List<QualityElement> findAllByProfile(long clientId, long profileId) {
        calls.add("findAllByProfile");
        return cells.entrySet().stream().filter(entry -> entry.getKey().clientId() == clientId
                && entry.getKey().profileId() == profileId).map(Map.Entry::getValue).toList();
    }

    private record Cell(long clientId, long profileId, String category, String checkElementType, String qualityElementType) { }
    private record MatrixContext(long clientId, long profileId) { }
}
