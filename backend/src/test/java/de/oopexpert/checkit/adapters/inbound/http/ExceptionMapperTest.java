package de.oopexpert.checkit.adapters.inbound.http;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertSame;

import java.lang.reflect.InvocationTargetException;
import org.junit.jupiter.api.Test;

class ExceptionMapperTest {

    @Test
    void unwrapsNestedInvocationTargetExceptions() {
        IllegalStateException cause = new IllegalStateException("echt");
        Exception wrapped = new InvocationTargetException(new InvocationTargetException(cause));

        assertSame(cause, ExceptionMapper.unwrap(wrapped));
    }

    @Test
    void keepsOrdinaryExceptionsAndTheirCauses() {
        RuntimeException outer = new RuntimeException("aussen", new IllegalStateException("innen"));

        assertSame(outer, ExceptionMapper.unwrap(outer));
    }

    @Test
    void mapsStatusToStableCodes() {
        assertEquals("BAD_REQUEST", ExceptionMapper.codeForStatus(400));
        assertEquals("NOT_FOUND", ExceptionMapper.codeForStatus(404));
        assertEquals("PAYLOAD_TOO_LARGE", ExceptionMapper.codeForStatus(413));
        assertEquals("UNSUPPORTED_MEDIA_TYPE", ExceptionMapper.codeForStatus(415));
        assertEquals("INTERNAL_ERROR", ExceptionMapper.codeForStatus(500));
    }
}
