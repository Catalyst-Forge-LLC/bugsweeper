<script lang="ts">
  import { page } from "$app/state";
</script>

<h2>Something broke</h2>
<p class="lede">{page.error?.message ?? "Unknown error"}</p>
