package de.oopexpert.checkit.adapters.inbound.http;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertTrue;

import de.oopexpert.checkit.domain.AccessDeniedException;
import de.oopexpert.checkit.domain.ClientAlreadyExistsException;
import de.oopexpert.checkit.domain.RightsSetupUnavailableException;
import io.javalin.http.Context;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Proxy;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;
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

    @Test
    void accessDeniedReturnsForbiddenWithoutExceptionDetails() {
        AtomicInteger status = new AtomicInteger();
        AtomicReference<String> body = new AtomicReference<>();
        Context context = (Context) Proxy.newProxyInstance(Context.class.getClassLoader(), new Class<?>[] {Context.class},
                (proxy, method, args) -> {
                    if (method.getName().equals("status") && args[0] instanceof Integer value) status.set(value);
                    if (method.getName().equals("result") && args[0] instanceof String value) body.set(value);
                    return proxy;
                });
        new ExceptionMapper(new JsonSupport()).handle(new AccessDeniedException(), context);

        assertEquals(403, status.get());
        assertTrue(body.get().contains("\"code\":\"FORBIDDEN\""));
        assertFalse(body.get().contains(AccessDeniedException.class.getName()));
    }

    @Test
    void mapsJavalinPayloadTooLargeResponseToStableProblem() {
        AtomicInteger status = new AtomicInteger();
        AtomicReference<String> body = new AtomicReference<>();
        Context context = (Context) Proxy.newProxyInstance(Context.class.getClassLoader(), new Class<?>[] {Context.class},
                (proxy, method, args) -> {
                    if (method.getName().equals("status") && args[0] instanceof Integer value) status.set(value);
                    if (method.getName().equals("result") && args[0] instanceof String value) body.set(value);
                    return proxy;
                });

        new ExceptionMapper(new JsonSupport()).handle(new io.javalin.http.ContentTooLargeResponse("private detail"), context);

        assertEquals(413, status.get());
        assertTrue(body.get().contains("\"code\":\"PAYLOAD_TOO_LARGE\""));
        assertFalse(body.get().contains("private detail"));
    }

    @Test
    void mapsCentralJsonReaderPayloadLimitToStableProblem() {
        AtomicInteger status = new AtomicInteger();
        AtomicReference<String> body = new AtomicReference<>();
        Context context = (Context) Proxy.newProxyInstance(Context.class.getClassLoader(), new Class<?>[] {Context.class},
                (proxy, method, args) -> {
                    if (method.getName().equals("status") && args[0] instanceof Integer value) status.set(value);
                    if (method.getName().equals("result") && args[0] instanceof String value) body.set(value);
                    return proxy;
                });

        new ExceptionMapper(new JsonSupport()).handle(new HttpProblemException(413, "PAYLOAD_TOO_LARGE"), context);

        assertEquals(413, status.get());
        assertTrue(body.get().contains("\"code\":\"PAYLOAD_TOO_LARGE\""));
        assertFalse(body.get().contains("PAYLOAD_TOO_LARGE\"\""));
    }

    @Test
    void mapsRightsSetupFailureWithoutExposingTechnicalDetails() {
        AtomicInteger status = new AtomicInteger();
        AtomicReference<String> body = new AtomicReference<>();
        Context context = (Context) Proxy.newProxyInstance(Context.class.getClassLoader(), new Class<?>[] {Context.class},
                (proxy, method, args) -> {
                    if (method.getName().equals("status") && args[0] instanceof Integer value) status.set(value);
                    if (method.getName().equals("result") && args[0] instanceof String value) body.set(value);
                    return proxy;
                });

        new ExceptionMapper(new JsonSupport()).handle(
                new RightsSetupUnavailableException(new IllegalStateException("private SQL detail")), context);

        assertEquals(503, status.get());
        assertTrue(body.get().contains("\"code\":\"RIGHTS_SETUP_UNAVAILABLE\""));
        assertFalse(body.get().contains("private SQL detail"));
    }

    @Test
    void mapsClientAlreadyExistsToConflictWithNameFieldError() {
        AtomicInteger status = new AtomicInteger();
        AtomicReference<String> body = new AtomicReference<>();
        Context context = (Context) Proxy.newProxyInstance(Context.class.getClassLoader(), new Class<?>[] {Context.class},
                (proxy, method, args) -> {
                    if (method.getName().equals("status") && args[0] instanceof Integer value) status.set(value);
                    if (method.getName().equals("result") && args[0] instanceof String value) body.set(value);
                    return proxy;
                });
        new ExceptionMapper(new JsonSupport()).handle(new ClientAlreadyExistsException(), context);
        assertEquals(409, status.get());
        assertTrue(body.get().contains("\"code\":\"CLIENT_ALREADY_EXISTS\""));
        assertTrue(body.get().contains("\"code\":\"NAME_TAKEN\""));
    }
}
