export default function bindValue(name, type) {
  const mixin = {
    emits: ['update:modelValue'],
    props: {
      modelValue: {
        type,
        required: true,
      },
    },
    computed: {},
  };

  mixin.computed[name] = {
    get() {
      return this.modelValue;
    },
    set(value) {
      this.$emit('update:modelValue', value);
    },
  };

  return mixin;
}
