import { defineAsyncComponent } from 'vue';

const components = import.meta.glob('../components/*.vue');

export default function registerComponents(app) {
  for (const [path, component] of Object.entries(components)) {
    app.component(path.split('/').pop().replace('.vue', ''), defineAsyncComponent(component));
  }
}
