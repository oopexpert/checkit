package de.oopexpert.checkit.domain.system;

import static org.junit.jupiter.api.Assertions.assertEquals;

import org.junit.jupiter.api.Test;

class StatusReportTest {

    @Test
    void overallIsErrorWhenAnyComponentIsNotOk() {
        assertEquals(Overall.OK, StatusReport.of(ComponentState.OK, ComponentState.OK).overall());
        assertEquals(Overall.ERROR, StatusReport.of(ComponentState.OK, ComponentState.UNREACHABLE).overall());
        assertEquals(Overall.ERROR, StatusReport.of(ComponentState.UNREACHABLE, ComponentState.OK).overall());
        assertEquals(Overall.ERROR, StatusReport.of(ComponentState.UNREACHABLE, ComponentState.UNREACHABLE).overall());
    }

    @Test
    void databaseStateMapsToComponentState() {
        assertEquals(ComponentState.OK, DatabaseState.UP.toComponentState());
        assertEquals(ComponentState.UNREACHABLE, DatabaseState.UNREACHABLE.toComponentState());
    }
}
