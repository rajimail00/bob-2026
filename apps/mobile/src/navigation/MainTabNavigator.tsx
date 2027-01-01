import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import type { RouteProp } from "@react-navigation/native";
import { useTranslation } from "react-i18next";
import { PostJobScreen } from "@/features/orders/screens/PostJobScreen";
import { CustomBottomNavBar } from "@/components/navigation/CustomBottomNavBar";
import { HomeStackNavigator } from "./HomeStackNavigator";
import { OrdersStackNavigator } from "./OrdersStackNavigator";
import { ProfileStackNavigator } from "./ProfileStackNavigator";
import type { MainTabParamList } from "./types";

const Tab = createBottomTabNavigator<MainTabParamList>();

export function MainTabNavigator() {
  const { t } = useTranslation();
  const labels: Record<keyof MainTabParamList, string> = {
    Home: t("navigation.home"),
    Orders: t("navigation.orders"),
    Post: t("navigation.post"),
    Profile: t("navigation.profile"),
  };

  return (
    <Tab.Navigator
      screenOptions={({ route }: { route: RouteProp<MainTabParamList, keyof MainTabParamList> }) => ({
        headerShown: false,
        tabBarHideOnKeyboard: true,
      })}
      tabBar={(props) => <CustomBottomNavBar {...props} />}
    >
      <Tab.Screen name="Home" component={HomeStackNavigator} />
      <Tab.Screen name="Orders" component={OrdersStackNavigator} />
      <Tab.Screen name="Post" component={PostJobScreen} />
      <Tab.Screen name="Profile" component={ProfileStackNavigator} />
    </Tab.Navigator>
  );
}
