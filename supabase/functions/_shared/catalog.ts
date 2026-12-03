export const cities: Record<string, string> = {
  medellin: 'Medellín', envigado: 'Envigado', sabaneta: 'Sabaneta', bello: 'Bello',
  itagui: 'Itagüí', caldas: 'Caldas', 'la-estrella': 'La Estrella', copacabana: 'Copacabana',
  girardota: 'Girardota', barbosa: 'Barbosa',
};
export const zones: Record<string, Record<string, string>> = {
  medellin: {
    'el-poblado': 'El Poblado', 'laureles-estadio': 'Laureles–Estadio', 'la-candelaria': 'La Candelaria',
    belen: 'Belén', 'san-javier': 'San Javier', 'buenos-aires': 'Buenos Aires', 'la-america': 'La América',
    'villa-hermosa': 'Villa Hermosa', 'san-cristobal': 'San Cristóbal',
  },
};
export const usefulLabels: Record<string, string> = {
  hours: 'Horarios', appointment: 'Cita previa', coverage: 'Cobertura', delivery: 'Domicilios',
  shipping: 'Envíos', home_service: 'Atención a domicilio', pickup: 'Recogida',
  customization: 'Personalización', buying: 'Modalidad de compra', lead_time: 'Tiempo de entrega',
  payment: 'Métodos de pago', sales: 'Tipo de venta', audience: 'Público', languages: 'Idiomas',
  education: 'Formación', experience: 'Experiencia', certificates: 'Certificaciones',
  parking: 'Estacionamiento', accessibility: 'Accesibilidad', pets: 'Pet friendly', other: 'Otro',
};
export const usefulFlags = ['appointment', 'delivery', 'shipping', 'home_service', 'pickup', 'customization', 'parking', 'accessibility', 'pets'];
export const hourModes = { fixed: 'Horario fijo', weekly: 'Varía según el día', appointment: 'Con cita previa', flexible: 'Horario flexible' } as const;
