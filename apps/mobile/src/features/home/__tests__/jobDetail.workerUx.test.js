import React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { JobDetailScreen } from "../screens/JobDetailScreen";

const mockUseJob = jest.fn();
const mockUseMyApplications = jest.fn();
const mockNavigate = jest.fn();
let mockCurrentUser = { id: "worker-1", workerProfile: { categories: ["cleaning"], serviceHours: "standard" } };

jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));

jest.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key, params) => (params ? `${key}:${JSON.stringify(params)}` : key),
    i18n: { language: "en" },
  }),
}));

jest.mock("@/features/auth/store/authStore", () => ({
  useAuthStore: (selector) => selector({ user: mockCurrentUser }),
}));

jest.mock("../hooks/useJobs", () => ({
  useJob: (...args) => mockUseJob(...args),
  useCompleteJob: () => ({ mutateAsync: jest.fn(), isPending: false }),
  useCancelJob: () => ({ mutateAsync: jest.fn(), isPending: false }),
  useDeleteJob: () => ({ mutateAsync: jest.fn(), isPending: false }),
  useReportProblem: () => ({ mutateAsync: jest.fn(), isPending: false }),
}));

jest.mock("@/features/applications/hooks/useApplications", () => ({
  useJobApplicants: () => ({ data: [], isLoading: false }),
  useMyApplications: () => mockUseMyApplications(),
  useRespondToOffer: () => ({ mutateAsync: jest.fn(), isPending: false }),
}));

jest.mock("@/features/messages/hooks/useJobConversations", () => ({
  useJobConversations: () => ({ data: [] }),
}));

jest.mock("@/features/applications/components/ApplyForm", () => {
  const React = require("react");
  const { Text } = require("react-native");
  return { ApplyForm: () => React.createElement(Text, null, "ApplyForm") };
});

jest.mock("@/features/applications/components/ApplicantListRow", () => ({
  ApplicantListRow: () => null,
}));

jest.mock("@/features/reviews/components/RatingForm", () => ({
  RatingForm: () => null,
}));

jest.mock("../components/MediaCarousel", () => ({
  MediaCarousel: () => null,
}));

jest.mock("../components/ReportProblemModal", () => ({
  ReportProblemModal: () => null,
}));

jest.mock("../components/IconValue", () => {
  const React = require("react");
  const { Text } = require("react-native");
  return { IconValue: ({ value }) => React.createElement(Text, null, value) };
});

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

jest.mock("@/components/ui/Card", () => {
  const React = require("react");
  const { View } = require("react-native");
  return { Card: ({ children }) => React.createElement(View, null, children) };
});

jest.mock("@/components/ui/Avatar", () => {
  const React = require("react");
  const { Text } = require("react-native");
  return { Avatar: ({ name }) => React.createElement(Text, { testID: "avatar" }, name) };
});

jest.mock("@/components/ui/StatusPill", () => {
  const React = require("react");
  const { Text } = require("react-native");
  return { StatusPill: ({ label }) => React.createElement(Text, null, label) };
});

jest.mock("@/components/ui/SwipeToConfirm", () => ({
  SwipeToConfirm: () => null,
}));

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

jest.mock("@/components/ui/states/LoadingState", () => ({ LoadingState: () => null }));
jest.mock("@/components/ui/states/ErrorState", () => ({ ErrorState: () => null }));
jest.mock("@/components/ui/states/EmptyState", () => ({ EmptyState: () => null }));
jest.mock("@/lib/apiClient", () => ({ getApiErrorMessage: (_e, fallback) => fallback }));

function makeJob(overrides = {}) {
  return {
    _id: "job-1",
    clientId: {
      _id: "client-1",
      firstName: "Alice",
      lastName: "Client",
      photoUrl: "https://example.com/alice.jpg",
      rating: { average: 4.8, count: 5 },
    },
    categoryId: { _id: "cat-1", slug: "cleaning", name: { en: "Cleaning", de: "Reinigung", es: "Limpieza", fr: "Menage" }, icon: "sparkles", order: 1 },
    title: "Window cleaning",
    description: "Clean 4 windows",
    media: [],
    location: { type: "Point", coordinates: [10, 50] },
    address: "12 Main St",
    date: "2030-06-10T10:00:00.000Z",
    peopleNeeded: 1,
    budget: 80,
    recurrence: "none",
    isEmergency: false,
    paymentPreference: "cash",
    status: "active",
    createdAt: "2030-06-01T10:00:00.000Z",
    updatedAt: "2030-06-01T10:00:00.000Z",
    ...overrides,
  };
}

const navigation = {
  navigate: mockNavigate,
  getParent: () => ({ navigate: jest.fn() }),
  goBack: jest.fn(),
};

beforeEach(() => {
  jest.clearAllMocks();
  mockCurrentUser = { id: "worker-1", workerProfile: { categories: ["cleaning"], serviceHours: "standard" } };
});

test("shows posted user details to workers without showing Messages before applying", () => {
  mockUseJob.mockReturnValue({ isLoading: false, isError: false, data: makeJob() });
  mockUseMyApplications.mockReturnValue({ data: [] });

  render(<JobDetailScreen route={{ params: { jobId: "job-1" } }} navigation={navigation} />);

  expect(screen.getByText("jobDetail.postedBy")).toBeTruthy();
  expect(screen.getAllByText("Alice Client").length).toBeGreaterThanOrEqual(1);
  expect(screen.getByText('applicant.rating:{"average":"4.8","count":5}')).toBeTruthy();
  expect(screen.queryByText("jobDetail.messages")).toBeNull();
});

test("allows a worker with an offer to message the client before accepting and omits countdown timer when assigned", () => {
  mockUseJob.mockReturnValue({
    isLoading: false,
    isError: false,
    data: makeJob({ status: "offer_pending" }),
  });
  mockUseMyApplications.mockReturnValue({
    data: [{ _id: "app-1", jobId: { _id: "job-1" }, status: "offered" }],
  });

  const { rerender } = render(<JobDetailScreen route={{ params: { jobId: "job-1" } }} navigation={navigation} />);

  expect(screen.getByText("jobDetail.offerChatHint")).toBeTruthy();
  fireEvent.press(screen.getByText("jobDetail.messages"));
  expect(mockNavigate).toHaveBeenCalledWith("Chat", { jobId: "job-1", workerId: "worker-1" });

  mockUseJob.mockReturnValue({
    isLoading: false,
    isError: false,
    data: makeJob({ status: "assigned", assignedWorkerId: "worker-1" }),
  });
  mockUseMyApplications.mockReturnValue({
    data: [{ _id: "app-1", jobId: { _id: "job-1" }, status: "accepted" }],
  });

  rerender(<JobDetailScreen route={{ params: { jobId: "job-1" } }} navigation={navigation} />);

  expect(screen.queryByText("countdown.startsIn")).toBeNull();
  expect(screen.queryByText("countdown.underway")).toBeNull();
  expect(screen.getByText("jobDetail.messages")).toBeTruthy();
});

test("hides the Posted by card from the job owner", () => {
  mockCurrentUser = { id: "client-1" };
  mockUseJob.mockReturnValue({ isLoading: false, isError: false, data: makeJob() });
  mockUseMyApplications.mockReturnValue({ data: [] });

  render(<JobDetailScreen route={{ params: { jobId: "job-1" } }} navigation={navigation} />);

  expect(screen.queryByText("jobDetail.postedBy")).toBeNull();
});

test("shows Urgent pill on JobDetailScreen only for emergency jobs", () => {
  mockUseJob.mockReturnValue({
    isLoading: false,
    isError: false,
    data: makeJob({ isEmergency: true }),
  });
  mockUseMyApplications.mockReturnValue({ data: [] });

  const { rerender } = render(<JobDetailScreen route={{ params: { jobId: "job-1" } }} navigation={navigation} />);
  expect(screen.getByText("jobs.urgent")).toBeTruthy();

  mockUseJob.mockReturnValue({
    isLoading: false,
    isError: false,
    data: makeJob({ isEmergency: false }),
  });
  rerender(<JobDetailScreen route={{ params: { jobId: "job-1" } }} navigation={navigation} />);
  expect(screen.queryByText("jobs.urgent")).toBeNull();
});
