import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { AxiosError } from "axios";
import { LoginScreen } from "../screens/LoginScreen";

const mockLoginMutateAsync = jest.fn();
const mockResendMutateAsync = jest.fn();
const mockNavigate = jest.fn();

jest.mock("../hooks/useAuthMutations", () => ({
  useLogin: () => ({ mutateAsync: mockLoginMutateAsync, isPending: false }),
  useResendCode: () => ({ mutateAsync: mockResendMutateAsync, isPending: false }),
}));

jest.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key) => key,
    i18n: { language: "en", exists: () => false },
  }),
}));

jest.mock("@/lib/i18n", () => ({
  __esModule: true,
  default: { exists: () => false, t: (key) => key },
}));

jest.mock("@/features/auth/store/authStore", () => ({
  useAuthStore: { getState: () => ({ accessToken: null, refreshToken: null, signOut: jest.fn() }) },
}));

jest.mock("tamagui", () => {
  const React = require("react");
  const { View } = require("react-native");
  const Stack = ({ children, ...props }) => React.createElement(View, props, children);
  return { XStack: Stack, YStack: Stack };
});

jest.mock("@/components/ui/Screen", () => {
  const React = require("react");
  const { View } = require("react-native");
  return { Screen: ({ children }) => React.createElement(View, null, children) };
});

jest.mock("@/components/ui/Text", () => {
  const React = require("react");
  const { Text } = require("react-native");
  return { Text: ({ children, ...props }) => React.createElement(Text, props, children) };
});

jest.mock("@/components/ui/Button", () => {
  const React = require("react");
  const { TouchableOpacity, Text } = require("react-native");
  return {
    Button: ({ children, onPress }) =>
      React.createElement(TouchableOpacity, { onPress, accessibilityRole: "button" }, React.createElement(Text, null, children)),
  };
});

jest.mock("@/components/ui/Input", () => {
  const React = require("react");
  const { TextInput } = require("react-native");
  return {
    Input: ({ label, value, onChangeText, onBlur }) =>
      React.createElement(TextInput, { accessibilityLabel: label, value, onChangeText, onBlur }),
  };
});

jest.mock("@/components/ui/PasswordInput", () => {
  const React = require("react");
  const { TextInput } = require("react-native");
  return {
    PasswordInput: ({ label, value, onChangeText, onBlur }) =>
      React.createElement(TextInput, { accessibilityLabel: label, value, onChangeText, onBlur, secureTextEntry: true }),
  };
});

function createApiError(errorId) {
  return new AxiosError("Request failed", "ERR_BAD_REQUEST", undefined, undefined, {
    status: 403,
    data: { error: { code: "FORBIDDEN", errorId, message: errorId } },
  });
}

beforeEach(() => {
  jest.clearAllMocks();
});

test("resends OTP and navigates to VerifyEmail when login returns EMAIL_NOT_VERIFIED", async () => {
  mockLoginMutateAsync.mockRejectedValueOnce(createApiError("EMAIL_NOT_VERIFIED"));
  mockResendMutateAsync.mockResolvedValueOnce(undefined);

  render(<LoginScreen navigation={{ navigate: mockNavigate }} route={{ key: "Login", name: "Login" }} />);

  fireEvent.changeText(screen.getByLabelText("auth.emailLabel"), "user@example.com");
  fireEvent.changeText(screen.getByLabelText("auth.passwordLabel"), "correct-horse-1");
  fireEvent.press(screen.getByRole("button"));

  await waitFor(() => {
    expect(mockResendMutateAsync).toHaveBeenCalledWith("user@example.com");
    expect(mockNavigate).toHaveBeenCalledWith("VerifyEmail", { email: "user@example.com" });
  });
});

test("shows error without navigating when login fails with invalid credentials", async () => {
  mockLoginMutateAsync.mockRejectedValueOnce(createApiError("INVALID_CREDENTIALS"));

  render(<LoginScreen navigation={{ navigate: mockNavigate }} route={{ key: "Login", name: "Login" }} />);

  fireEvent.changeText(screen.getByLabelText("auth.emailLabel"), "user@example.com");
  fireEvent.changeText(screen.getByLabelText("auth.passwordLabel"), "wrong-password");
  fireEvent.press(screen.getByRole("button"));

  await waitFor(() => {
    expect(screen.getByText("common.genericError")).toBeTruthy();
  });
  expect(mockResendMutateAsync).not.toHaveBeenCalled();
  expect(mockNavigate).not.toHaveBeenCalled();
});
