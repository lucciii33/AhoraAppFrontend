import React, {useRef, useState} from 'react';
import {View, StyleSheet} from 'react-native';
import {TabBar, TabId} from '../components/TabBar';
import {useAuth} from '../context/AuthContext';
import {colors} from '../theme';
import DashboardScreen from '../screens/DashboardScreen';
import HomeScreen from '../screens/HomeScreen';
import LessonScreen from '../screens/LessonScreen';
import ChatsScreen from '../screens/ChatsScreen';

// Contenedor de las 4 tabs con la barra flotante. Reemplaza el enrutado por
// estado del prototipo (`screen`/`tab`) por navegación nativa: las tabs viven
// aquí; el resto de pantallas se apilan por encima con el Stack.
// Destino opcional dentro de una tab: quien la abre puede pedir que se
// posicione en una estación concreta en vez de arriba del todo.
export type TabFocus = 'tarea' | undefined;

export default function MainTabs({navigation}: any) {
  const {locale} = useAuth();
  const [tab, setTab] = useState<TabId>('dashboard');
  const [focus, setFocus] = useState<TabFocus>();
  // Pestaña desde la que se llegó a la actual, para que "atrás" vuelva ahí.
  const prevTab = useRef<TabId>('dashboard');
  const switchTab = (id: TabId, next?: TabFocus) => {
    if (id !== tab) prevTab.current = tab;
    setTab(id);
    setFocus(next);
  };
  const backTab = () => switchTab(prevTab.current === tab ? 'dashboard' : prevTab.current);

  return (
    <View style={styles.root}>
      {tab === 'dashboard' && (
        <DashboardScreen navigation={navigation} switchTab={switchTab} />
      )}
      {tab === 'home' && (
        <HomeScreen navigation={navigation} switchTab={switchTab} focus={focus} />
      )}
      {tab === 'lesson' && (
        <LessonScreen navigation={navigation} switchTab={switchTab} onBack={backTab} />
      )}
      {tab === 'chat' && (
        <ChatsScreen navigation={navigation} switchTab={switchTab} onBack={backTab} />
      )}
      <TabBar active={tab} onTab={switchTab} locale={locale} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {flex: 1, backgroundColor: colors.cream},
});
