package de.oopexpert.checkit;

import de.oopexpert.checkit.domain.check.Check;
import de.oopexpert.checkit.domain.check.CheckScope;
import de.oopexpert.checkit.domain.check.CheckPutResult;
import de.oopexpert.oopdi.annotation.Injectable;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Injectable(profiles = "port")
public class CheckRepositoryPort {
    public CheckRepositoryPort() { }

    /** Returns whether this call inserted a new row; false denotes an idempotent retry. */
    public CheckPutResult putWithStatus(CheckScope scope, UUID checkId, long profileId, String createdBy) {
        throw new UnsupportedOperationException();
    }

    /** Lists checks visible to this tenant and optional owner scope, newest first. */
    public List<Check> list(CheckScope scope) { throw new UnsupportedOperationException(); }

    /** Finds a visible check; a missing or foreign-owner check is reported as CHECK_NOT_FOUND. */
    public Optional<Check> find(CheckScope scope, UUID checkId) { throw new UnsupportedOperationException(); }

    /** Completes an open visible check; a repeated completion is rejected with CHECK_COMPLETED. */
    public Check complete(CheckScope scope, UUID checkId) { throw new UnsupportedOperationException(); }

    /** Reopens a completed visible check; an open check is rejected with CHECK_NOT_COMPLETED. */
    public Check reopen(CheckScope scope, UUID checkId) { throw new UnsupportedOperationException(); }

    /** Deletes a visible check and its entries; completed checks require explicit permission. */
    public void delete(CheckScope scope, UUID checkId, boolean mayDeleteCompleted) { throw new UnsupportedOperationException(); }

}
