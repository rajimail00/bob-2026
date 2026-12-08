import React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { JobCard } from "../components/JobCard";
import { JobFilterModal } from "../components/JobFilterModal";
import { getEmergencyRingRadiusMeters, JobMapView } from "../components/JobMapView";

const mockMapCircles = [];
const mockMapMarkers = [];

jest.mock("react-native-maps", () => {
  const React = require("react");
  const { View } = require("react-native");
  const MapView = React.forwardRef(({ children, ...props }, _ref) =>
    React.createElement(View, { testID: "map-view", ...props }, children)
  );
  return {
    __esModule: true,
    default: MapView,
    Circle: (props) => {
      mockMapCircles.push(props);
      return React.createElement(View, { testID: "map-circle" });
    },
    Marker: (props) => {
      mockMapMarkers.push(props);
      return React.createElement(View, { testID: "map-marker" });
    },
  };
});

jest.mock("../constants/categoryMarkerImages", () => ({
  getCategoryMarkerImage: () => 1,
}));

jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("expo-video", () => ({ VideoView: () => null, useVideoPlayer: () => ({}) }));
jest.mock("@react-native-community/slider", () => () => null);
jest.mock("react-native-safe-area-context", () => {
  const React = require("react");
  const { View } = require("react-native");
  return { SafeAreaView: ({ children }) => React.createElement(View, null, children) };
});

jest.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key) => key,
    i18n: { language: "en" },
  }),
}));

jest.mock("@/design/tokens", () => ({
  color: { brand600: "#4F8266" },
}));

jest.mock("tamagui", () => {
  const React = require("react");
  const { TouchableOpacity, View } = require("react-native");
  const Stack = ({ children, onPress, ...props }) =>
    onPress
      ? React.createElement(TouchableOpacity, { onPress, ...props }, children)
      : React.createElement(View, props, children);
  return { XStack: Stack, YStack: Stack };
});

jest.mock("@/components/ui/Card", () => {
  const React = require("react");
  const { View } = require("react-native");
  return { Card: ({ children }) => React.createElement(View, null, children) };
});

jest.mock("@/components/ui/StatusPill", () => {
  const React = require("react");
  const { Text } = require("react-native");
  return { StatusPill: ({ label }) => React.createElement(Text, null, label) };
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
      React.createElement(TouchableOpacity, { onPress }, React.createElement(Text, null, children)),
  };
});

jest.mock("@/components/ui/NumberStepper", () => ({
  NumberStepper: () => null,
}));

jest.mock("../components/CategoryTile", () => ({
  CategoryTile: () => null,
}));

function makeJob(isEmergency) {
  return {
    _id: "job-1",
    clientId: "client-1",
    categoryId: {
      _id: "cat-1",
      slug: "cleaning",
      icon: "sparkles",
      order: 0,
      name: { en: "Cleaning", de: "Reinigung", es: "Limpieza", fr: "Menage" },
    },
    title: "Urgent leak repair",
    description: "Water pipe leaking",
    media: [],
    location: { type: "Point", coordinates: [10, 50] },
    address: "Berlin",
    date: "2030-06-10T10:00:00.000Z",
    peopleNeeded: 1,
    budget: 120,
    recurrence: "none",
    isEmergency,
    paymentPreference: "cash",
    status: "active",
    createdAt: "2030-06-01T10:00:00.000Z",
    updatedAt: "2030-06-01T10:00:00.000Z",
  };
}

test("JobCard shows Urgent pill only for emergency jobs", () => {
  const { rerender } = render(<JobCard job={makeJob(true)} />);
  expect(screen.getByText("jobs.urgent")).toBeTruthy();

  rerender(<JobCard job={makeJob(false)} />);
  expect(screen.queryByText("jobs.urgent")).toBeNull();
});

test("JobFilterModal toggles emergencyOnly filter", () => {
  const onChange = jest.fn();

  render(
    <JobFilterModal
      visible
      onClose={jest.fn()}
      categories={[]}
      filters={{ categoryIds: [], minBudget: 0, maxBudget: 1000, peopleNeeded: null, emergencyOnly: false }}
      onChange={onChange}
      onClear={jest.fn()}
    />
  );

  fireEvent.press(screen.getByRole("switch", { name: "filters.emergencyOnly" }));
  expect(onChange).toHaveBeenCalledWith({
    categoryIds: [],
    minBudget: 0,
    maxBudget: 1000,
    peopleNeeded: null,
    emergencyOnly: true,
  });
});

test("JobMapView draws a narrow red ring only around emergency pins", () => {
  mockMapCircles.length = 0;
  mockMapMarkers.length = 0;

  const emergencyJob = { ...makeJob(true), _id: "job-emergency", location: { type: "Point", coordinates: [10.1, 50.1] } };
  const regularJob = { ...makeJob(false), _id: "job-regular", location: { type: "Point", coordinates: [10.2, 50.2] } };

  render(
    <JobMapView
      jobs={[emergencyJob, regularJob]}
      userCoords={null}
      searchedCoords={null}
      radiusKm={18}
      onSelectJob={jest.fn()}
    />
  );

  expect(mockMapCircles).toHaveLength(1);
  expect(mockMapCircles[0]).toMatchObject({
    center: { latitude: 50.1, longitude: 10.1 },
    strokeColor: "rgba(193, 85, 75, 0.9)",
    strokeWidth: 1.5,
    fillColor: "rgba(193, 85, 75, 0.05)",
  });
  expect(mockMapMarkers.map((marker) => marker.zIndex)).toEqual([4, 2]);
  expect(getEmergencyRingRadiusMeters(0.01)).toBe(48);
  expect(getEmergencyRingRadiusMeters(0.001)).toBe(25);
});
