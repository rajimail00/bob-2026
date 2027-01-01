import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useNavigation, type NavigationProp } from "@react-navigation/native";
import { useCallback, useState } from "react";
import { Pressable } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Circle, XStack, YStack } from "tamagui";
import { BobLogo } from "@/components/brand/BobLogo";
import type { MainTabParamList } from "@/navigation/types";

type MainTabNavigationProp = NavigationProp<MainTabParamList>;

// Props from bottom tab navigator
interface CustomBottomNavBarProps {
  state: any;
}

export function CustomBottomNavBar({ state }: CustomBottomNavBarProps) {
  const insets = useSafeAreaInsets();
  const [isPostButtonVisible, setIsPostButtonVisible] = useState(false);
  const navigation = useNavigation<MainTabNavigationProp>();

  // Auto-hide + button when on Post tab or away from Home/Orders/Profile tabs
  useFocusEffect(
    useCallback(() => {
      const currentTab = state.routes[state.index]?.name;

      // Hide + button if we're NOT on Home, Orders, or Profile tabs
      if (currentTab !== "Home" && currentTab !== "Orders" && currentTab !== "Profile") {
        setIsPostButtonVisible(false);
      }
    }, [state])
  );

  const handleLogoPress = () => {
    if (isPostButtonVisible) {
      // If + button is visible, navigate to home
      (navigation as any).navigate("Home");
    } else {
      // If + button is not visible, show it
      setIsPostButtonVisible(true);
    }
  };

  const handleOrdersPress = () => {
    navigation.navigate("Orders", { screen: "OrdersList" });
  };

  const handlePostPress = () => {
    setIsPostButtonVisible(false);
    navigation.navigate("Post");
  };

  const handleProfilePress = () => {
    navigation.navigate("Profile", { screen: "ProfileOverview" });
  };

  const bottomPadding = Math.max(insets.bottom, 6);

  return (
    <YStack
      backgroundColor="transparent"
      paddingBottom={bottomPadding}
      paddingHorizontal="$4"
      alignItems="center"
      justifyContent="center"
      minHeight={72 + bottomPadding}
      position="relative"
    >
      {/* + Button - absolutely positioned above logo */}
      {isPostButtonVisible && (
        <Circle
          size={60}
          backgroundColor="$primary"
          alignItems="center"
          justifyContent="center"
          zIndex={1000}
          onPress={handlePostPress}
          borderWidth={3}
          borderColor="white"
          position="absolute"
          bottom={120}
          left="50%"
          transform={[{ translateX: -30 }]}
        >
          <Ionicons name="add" size={32} color="white" />
        </Circle>
      )}

      {/* Main nav bar */}
      <XStack
        backgroundColor="$primary"
        borderRadius="$pill"
        height={72}
        width="100%"
        alignItems="center"
        justifyContent="space-between"
        paddingHorizontal="$6"
        gap="$4"
      >
        {/* Left: Orders icon */}
        <Pressable
          onPress={handleOrdersPress}
          style={{
            width: 48,
            height: 48,
            alignItems: "center",
            justifyContent: "center",
          }}
          accessibilityRole="button"
          accessibilityLabel="Orders"
        >
          <Ionicons name="copy-outline" size={24} color="white" />
        </Pressable>

        {/* Center: Logo */}
        <Pressable
          onPress={handleLogoPress}
          style={{
            flex: 1,
            alignItems: "center",
            justifyContent: "center",
          }}
          accessibilityRole="button"
          accessibilityLabel="Toggle post button"
        >
          <Circle
            size={70}
            alignItems="center"
            justifyContent="center"
            borderWidth={3}
            borderColor="white"
            position="relative"
          >
            <BobLogo size={50} />
          </Circle>
        </Pressable>

        {/* Right: Profile icon */}
        <Pressable
          onPress={handleProfilePress}
          style={{
            width: 48,
            height: 48,
            alignItems: "center",
            justifyContent: "center",
          }}
          accessibilityRole="button"
          accessibilityLabel="Profile"
        >
          <Ionicons name="person-outline" size={24} color="white" />
        </Pressable>
      </XStack>
    </YStack>
  );
}
